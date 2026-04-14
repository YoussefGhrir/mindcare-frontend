import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, interval, Observable, of, switchMap } from 'rxjs';
import { catchError, timeout } from 'rxjs/operators';
import { environment } from '../../../environments/environment';

export interface AppNotification {
  id?: number;
  userId: number;
  message: string;
  type: 'INFO' | 'WARNING' | 'CRITICAL';
  read: boolean;
  incidentId?: number;
  createdAt?: string;
}

@Injectable({ providedIn: 'root' })
export class NotificationService {
  /** Same rules as {@link AuthService} usersApi — avoids ng serve proxy when users-service is direct. */
  private readonly reqTimeoutMs = 8000;
  private unreadCount$ = new BehaviorSubject<number>(0);

  unreadCount = this.unreadCount$.asObservable();

  constructor(private http: HttpClient) {}

  private notificationsBase(): string {
    if (environment.useUsersServiceDirect && environment.usersServiceBaseUrl) {
      const base = environment.usersServiceBaseUrl.replace(/\/$/, '');
      return `${base}/users/notifications`;
    }
    return `${environment.apiUrl}/users/notifications`;
  }

  startPolling(userId: number): void {
    interval(30000).pipe(
      switchMap(() => this.getUnreadCount(userId))
    ).subscribe(data => this.unreadCount$.next(data.count));

    this.getUnreadCount(userId).subscribe(data => this.unreadCount$.next(data.count));
  }

  getByUser(userId: number): Observable<AppNotification[]> {
    const url = `${this.notificationsBase()}/user/${userId}`;
    return this.http.get<AppNotification[]>(url).pipe(
      timeout(this.reqTimeoutMs),
      catchError(() => of([]))
    );
  }

  getUnreadCount(userId: number): Observable<{ count: number }> {
    const url = `${this.notificationsBase()}/user/${userId}/count`;
    return this.http.get<{ count: number }>(url).pipe(
      timeout(this.reqTimeoutMs),
      catchError(() => of({ count: 0 }))
    );
  }

  markRead(id: number): Observable<AppNotification> {
    return this.http.patch<AppNotification>(`${this.notificationsBase()}/${id}/read`, {}).pipe(
      timeout(this.reqTimeoutMs)
    );
  }

  markAllRead(userId: number): Observable<void> {
    return this.http.patch<void>(`${this.notificationsBase()}/user/${userId}/read-all`, {}).pipe(
      timeout(this.reqTimeoutMs)
    );
  }

  create(notification: Omit<AppNotification, 'id' | 'read' | 'createdAt'>): Observable<AppNotification> {
    return this.http.post<AppNotification>(this.notificationsBase(), notification);
  }
}
