import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Game } from '../../models/game';

@Component({
  selector: 'app-game-card',
  standalone: true,
  imports: [CommonModule],
  template: `
    <article class="card" (click)="openGame()">
      <div class="thumb">
        <img
          [src]="game.thumbnail"
          [alt]="game.name"
          loading="lazy"
          (error)="onImageError($event)"
        />
      </div>
      <div class="body">
        <h3 class="title" [title]="game.name">{{ game.name }}</h3>
        <p class="desc">{{ game.description }}</p>
        <div class="footer">
          <span class="pill">{{ game.category }}</span>
          <button type="button" class="play" [attr.aria-label]="'Play ' + game.name">
            <svg class="play-icon" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M4.5 2.8v10.4a.8.8 0 0 0 1.2.7l8.4-5.2a.8.8 0 0 0 0-1.4L5.7 2.1a.8.8 0 0 0-1.2.7z" />
            </svg>
            Play
          </button>
        </div>
      </div>
    </article>
  `,
  styles: [
    `
      :host {
        display: block;
        height: 100%;
      }

      .card {
        display: flex;
        flex-direction: column;
        height: 100%;
        background: #fff;
        border: 1px solid #e5e7eb;
        border-radius: 14px;
        overflow: hidden;
        cursor: pointer;
        box-shadow: 0 1px 2px rgba(16, 24, 40, 0.06), 0 1px 3px rgba(16, 24, 40, 0.08);
        transition: transform 200ms ease, box-shadow 200ms ease, border-color 200ms ease;
      }

      .card:hover,
      .card:focus-within {
        transform: translateY(-4px);
        border-color: #c7d2fe;
        box-shadow: 0 12px 24px -6px rgba(16, 24, 40, 0.16), 0 4px 8px -4px rgba(16, 24, 40, 0.08);
      }

      .thumb {
        aspect-ratio: 4 / 3;
        background: #0f172a;
        overflow: hidden;
      }

      .thumb img {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: cover;
        transition: transform 300ms ease;
      }

      .card:hover .thumb img {
        transform: scale(1.04);
      }

      .body {
        display: flex;
        flex-direction: column;
        flex: 1;
        padding: 16px 18px 18px;
      }

      .title {
        margin: 0 0 6px;
        font-size: 1.0625rem;
        font-weight: 700;
        line-height: 1.3;
        color: #111827;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .desc {
        margin: 0;
        font-size: 0.875rem;
        line-height: 1.5;
        color: #4b5563;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
        min-height: 3em;
      }

      .footer {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-top: auto;
        padding-top: 16px;
      }

      .pill {
        display: inline-flex;
        align-items: center;
        padding: 4px 10px;
        font-size: 0.75rem;
        font-weight: 600;
        line-height: 1.4;
        letter-spacing: 0.01em;
        color: #4338ca;
        background: #eef2ff;
        border-radius: 9999px;
        white-space: nowrap;
      }

      .play {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 8px 16px;
        font-size: 0.875rem;
        font-weight: 600;
        line-height: 1.25;
        color: #fff;
        background: #059669;
        border: 0;
        border-radius: 10px;
        box-shadow: 0 1px 2px rgba(5, 150, 105, 0.3);
        opacity: 1;
        transition: background-color 150ms ease, box-shadow 150ms ease;
      }

      .play:hover {
        opacity: 1;
        background: #047857;
      }

      .play:focus-visible {
        outline: 3px solid #818cf8;
        outline-offset: 2px;
      }

      .play-icon {
        width: 12px;
        height: 12px;
        fill: currentColor;
      }

      @media (prefers-reduced-motion: reduce) {
        .card,
        .thumb img {
          transition: none;
        }
        .card:hover,
        .card:focus-within,
        .card:hover .thumb img {
          transform: none;
        }
      }
    `,
  ],
})
export class GameCardComponent {
  @Input() game!: Game;

  openGame(): void {
    window.location.href = '/' + this.game.path;
  }

  onImageError(event: any): void {
    event.target.src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="300" height="200"%3E%3Crect fill="%23e5e7eb" width="300" height="200"/%3E%3Ctext x="50%25" y="50%25" text-anchor="middle" dy=".3em" fill="%23999" font-size="18"%3ENo Image%3C/text%3E%3C/svg%3E';
  }
}
