import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';

const OFFICIEL_ACTIVITY_PATHS = [
  '/officiel/dashboard',
  '/officiel/quiz-list',
  '/officiel/results',
  '/officiel/performance',
] as const;

@Component({
  selector: 'app-header',
  standalone: false,
  templateUrl: './header.html',
  styleUrl: './header.css',
})
export class Header {
  constructor(
    public authService: AuthService,
    private router: Router
  ) {}

  /** Patient / caregiver: CVP `/officiel`. Staff: back office `/admin`. */
  get activitiesNavLink(): string {
    return this.authService.hasStaffDashboardAccess() ? '/admin' : '/officiel/quiz-list';
  }

  /** Highlight Activities: patient CVP area or full staff `/admin` scope. */
  get isActivitiesNavActive(): boolean {
    const path = this.router.url.split('?')[0];
    if (this.authService.hasStaffDashboardAccess()) {
      return path === '/admin' || path.startsWith('/admin/');
    }
    return OFFICIEL_ACTIVITY_PATHS.some((p) => path === p);
  }

  /** Incident report: caregivers and volunteers only. */
  get showIncidentReportLink(): boolean {
    const r = this.authService.getRole();
    return r === 'CAREGIVER' || r === 'VOLUNTEER';
  }

  /** GPS / movement: patient and caregiver (staff uses `/admin/patient-movement`). */
  get showMovementLink(): boolean {
    const r = this.authService.getRole();
    return r === 'PATIENT' || r === 'CAREGIVER' || r === 'VOLUNTEER';
  }

  /** Safe zones: caregivers & volunteers (linked patients); staff uses `/admin/safe-zones`. */
  get showSafeZonesLink(): boolean {
    const r = this.authService.getRole();
    return r === 'CAREGIVER' || r === 'VOLUNTEER';
  }

  /** Incidents dropdown (Report + list): caregivers and volunteers only. */
  get isCaregiverVolunteerIncidentsMenu(): boolean {
    return this.showIncidentReportLink;
  }

  get isIncidentsDropdownActive(): boolean {
    const p = this.router.url.split('?')[0];
    return p.startsWith('/incidents');
  }

  get profileInitials(): string {
    const u = this.authService.getCurrentUser();
    if (!u) return '?';
    const a = (u.firstName || '?').charAt(0);
    const b = (u.lastName || '').charAt(0);
    return (a + b).toUpperCase();
  }

  logout(): void {
    this.authService.logout();
  }
}
