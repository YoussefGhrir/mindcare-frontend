import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { map } from 'rxjs/operators';
import { AuthService } from '../../core/services/auth.service';
import { User } from '../../core/models/user.model';
import {
  LocalizationUser,
  SafeZone,
  SafeZoneService,
} from '../../core/services/safe-zone.service';
import { SafeZoneOsmMapComponent } from './safe-zone-osm-map/safe-zone-osm-map.component';

/** Same default center as the OSM map when no zone exists yet (Tunisia). */
const DEFAULT_MAP_CENTER = { lat: 36.8065, lng: 10.1815 };

@Component({
  selector: 'app-localization-management',
  standalone: true,
  imports: [CommonModule, FormsModule, SafeZoneOsmMapComponent],
  templateUrl: './localization-management.component.html',
  styleUrls: ['./localization-management.component.css'],
})
export class LocalizationManagementComponent implements OnInit {
  user: User | null = null;
  patients: LocalizationUser[] = [];
  zones: SafeZone[] = [];
  filteredZones: SafeZone[] = [];

  selectedPatientFilter: number | 'ALL' = 'ALL';
  editing = false;
  loading = false;
  /** Map is shown on load so the zone can be placed immediately. */
  mapVisible = true;

  msg = '';
  msgType: 'ok' | 'err' | '' = '';

  /** Inline validation (English) for the create / edit form. */
  fieldErrors: {
    name?: string;
    patient?: string;
    location?: string;
  } = {};

  form: SafeZone = {
    name: '',
    patientId: 0,
    centerLatitude: DEFAULT_MAP_CENTER.lat,
    centerLongitude: DEFAULT_MAP_CENTER.lng,
    radius: 150,
  };

  constructor(
    private auth: AuthService,
    private localization: SafeZoneService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.user = this.auth.getCurrentUser();
    if (!this.user) {
      this.router.navigate(['/login-cover']);
      return;
    }

    if (!this.canManage) {
      return;
    }

    this.loadAll();
  }

  get canManage(): boolean {
    const role = this.user?.role;
    return (
      role === 'ADMIN' ||
      role === 'DOCTOR' ||
      role === 'CAREGIVER' ||
      role === 'VOLUNTEER'
    );
  }

  private toLocalizationUser(u: User): LocalizationUser {
    return {
      userId: u.userId,
      firstName: u.firstName,
      lastName: u.lastName,
      email: u.email,
      role: u.role,
    };
  }

  clearFieldErrors(): void {
    this.fieldErrors = {};
  }

  onFormFieldChange(): void {
    this.clearFieldErrors();
  }

  loadAll(): void {
    this.loading = true;
    const role = this.user?.role;
    const uid = this.user?.userId;

    const patients$ =
      role === 'CAREGIVER' && uid
        ? this.auth.getPatientsByCaregiver(uid).pipe(
            map((list) => (list || []).map((u) => this.toLocalizationUser(u)))
          )
        : role === 'VOLUNTEER' && uid
          ? this.auth.getPatientsByVolunteer(uid).pipe(
              map((list) => (list || []).map((u) => this.toLocalizationUser(u)))
            )
          : this.localization.getPatients();

    patients$.subscribe({
      next: (patients) => {
        this.patients = patients || [];
        if (this.patients.length && !this.form.patientId) {
          this.form.patientId = this.patients[0].userId;
        }

        this.localization.getSafeZones().subscribe({
          next: (zones) => {
            let list = zones || [];
            if (role === 'CAREGIVER' || role === 'VOLUNTEER') {
              const allowed = new Set(this.patients.map((p) => p.userId));
              list = list.filter((z) => allowed.has(z.patientId));
            }
            this.zones = list;
            this.applyFilter();
            this.loading = false;
          },
          error: (err: HttpErrorResponse) => {
            this.showMsg(this.httpErrorMessage(err, 'Failed to load safe zones.'), 'err');
            this.loading = false;
          },
        });
      },
      error: (err: HttpErrorResponse) => {
        this.showMsg(this.httpErrorMessage(err, 'Failed to load patients.'), 'err');
        this.loading = false;
      },
    });
  }

  private httpErrorMessage(err: HttpErrorResponse, fallback: string): string {
    const body = err.error;
    if (typeof body === 'string' && body.trim()) {
      return body.length > 200 ? fallback : body;
    }
    if (body && typeof body === 'object') {
      const m = (body as { message?: string; error?: string }).message;
      if (m && typeof m === 'string') {
        return m.length > 200 ? fallback : m;
      }
      const e = (body as { error?: string }).error;
      if (e && typeof e === 'string') {
        return e.length > 200 ? fallback : e;
      }
    }
    if (err.status === 0) {
      return 'Network error. Check your connection and try again.';
    }
    return fallback;
  }

  applyFilter(): void {
    if (this.selectedPatientFilter === 'ALL') {
      this.filteredZones = [...this.zones];
      return;
    }
    this.filteredZones = this.zones.filter((z) => z.patientId === this.selectedPatientFilter);
  }

  revealMap(): void {
    this.mapVisible = true;
  }

  resetForm(): void {
    this.editing = false;
    this.mapVisible = true;
    this.clearFieldErrors();
    this.form = {
      name: '',
      patientId: this.patients[0]?.userId || 0,
      centerLatitude: DEFAULT_MAP_CENTER.lat,
      centerLongitude: DEFAULT_MAP_CENTER.lng,
      radius: 150,
    };
  }

  editZone(zone: SafeZone): void {
    this.clearFieldErrors();
    this.editing = true;
    this.form = { ...zone };
    this.mapVisible = true;
  }

  saveZone(): void {
    this.clearFieldErrors();

    if (!this.form.name?.trim()) {
      this.fieldErrors.name = 'Please enter a name for this safe zone.';
    }

    if (!this.patients.length) {
      this.fieldErrors.patient =
        'No patients are available. You cannot create a safe zone until a patient is linked to your account.';
    } else if (!this.form.patientId) {
      this.fieldErrors.patient = 'Please select a patient to assign this zone to.';
    }

    const lat = Number(this.form.centerLatitude);
    const lng = Number(this.form.centerLongitude);
    if (
      Number.isNaN(lat) ||
      Number.isNaN(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      this.fieldErrors.location =
        'The zone center is invalid. Click the map or drag the pin to set a valid location.';
    }

    if (Object.keys(this.fieldErrors).length) {
      this.showMsg('Please fix the errors below.', 'err');
      return;
    }

    const payload: SafeZone = {
      ...this.form,
      radius: Number(this.form.radius),
      centerLatitude: Number(this.form.centerLatitude),
      centerLongitude: Number(this.form.centerLongitude),
    };

    if (this.editing && payload.id) {
      this.localization.updateSafeZone(payload.id, payload).subscribe({
        next: () => {
          this.showMsg('Safe zone updated successfully.', 'ok');
          this.resetForm();
          this.loadAll();
        },
        error: (err: HttpErrorResponse) =>
          this.showMsg(this.httpErrorMessage(err, 'Failed to update the safe zone.'), 'err'),
      });
      return;
    }

    this.localization.createSafeZone(payload).subscribe({
      next: () => {
        this.showMsg('Safe zone created successfully.', 'ok');
        this.resetForm();
        this.loadAll();
      },
      error: (err: HttpErrorResponse) =>
        this.showMsg(this.httpErrorMessage(err, 'Failed to create the safe zone.'), 'err'),
    });
  }

  deleteZone(zone: SafeZone): void {
    if (!zone.id) return;
    if (!confirm('Delete this safe zone? This cannot be undone.')) return;

    this.localization.deleteSafeZone(zone.id).subscribe({
      next: () => {
        this.showMsg('Safe zone deleted.', 'ok');
        this.loadAll();
      },
      error: (err: HttpErrorResponse) =>
        this.showMsg(this.httpErrorMessage(err, 'Failed to delete the safe zone.'), 'err'),
    });
  }

  onMapCenter(ev: { lat: number; lng: number }): void {
    this.form.centerLatitude = ev.lat;
    this.form.centerLongitude = ev.lng;
    if (this.fieldErrors.location) {
      delete this.fieldErrors.location;
    }
  }

  onMapRadiusMeters(r: number): void {
    this.form.radius = r;
  }

  getPatientLabel(patientId: number): string {
    const p = this.patients.find((x) => x.userId === patientId);
    return p ? `${p.firstName} ${p.lastName}` : `Patient ${patientId}`;
  }

  formatCoord(n: number | undefined): string {
    if (n == null || Number.isNaN(Number(n))) {
      return '—';
    }
    return Number(n).toFixed(5);
  }

  openZoneOnOsm(zone: SafeZone): void {
    const la = zone.centerLatitude;
    const lo = zone.centerLongitude;
    const url = `https://www.openstreetmap.org/?mlat=${la}&mlon=${lo}#map=16/${la}/${lo}`;
    window.open(url, '_blank');
  }

  private showMsg(message: string, type: 'ok' | 'err'): void {
    this.msg = message;
    this.msgType = type;
    setTimeout(() => {
      this.msg = '';
      this.msgType = '';
    }, 5000);
  }
}
