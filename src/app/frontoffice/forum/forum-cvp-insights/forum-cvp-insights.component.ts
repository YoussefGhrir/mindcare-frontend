import { Component, OnInit } from '@angular/core';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import {
  ForumService,
  Post,
  ForumStatsPayload,
} from '../../../core/services/forum.service';
import { AuthService } from '../../../core/services/auth.service';

/**
 * CVP / front office : indicateurs forum + top catégories + historique des fils archivés (inactifs).
 * (Non exposé dans le back-office admin.)
 */
@Component({
  selector: 'app-forum-cvp-insights',
  templateUrl: './forum-cvp-insights.component.html',
  styleUrls: [
    '../forum-shared.css',
    '../forum-home/forum-home.component.css',
    './forum-cvp-insights.component.css',
  ],
  standalone: false,
})
export class ForumCvpInsightsComponent implements OnInit {
  stats: ForumStatsPayload | null = null;
  inactiveRows: Post[] = [];
  loading = true;
  error: string | null = null;

  constructor(
    private forumService: ForumService,
    private authService: AuthService
  ) {}

  ngOnInit(): void {
    const uid = this.authService.getUserId();
    this.loading = true;
    forkJoin({
      stats: this.forumService.getForumStats().pipe(catchError(() => of(null))),
      inactive: this.forumService.getInactivePostsHistory(uid ?? undefined, 200).pipe(
        catchError(() => of([] as Post[]))
      ),
    }).subscribe({
      next: ({ stats, inactive }) => {
        this.stats = stats;
        this.inactiveRows = inactive ?? [];
        this.loading = false;
      },
      error: () => {
        this.error = 'Unable to load forum insights.';
        this.loading = false;
      },
    });
  }

  trackById(_i: number, p: Post): number {
    return p.id;
  }
}
