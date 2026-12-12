import { Injectable, signal } from '@angular/core';
import { DISMISS_DAYS, DONATED_DAYS, STORAGE_KEYS } from './donate.config';

const DAY_MS = 86_400_000;

/** Shared state for the donation appeal: banner visibility, thank-you note and the dialog. */
@Injectable({ providedIn: 'root' })
export class DonateService {
  readonly bannerVisible = signal(false);
  readonly thankYouVisible = signal(false);
  readonly dialogOpen = signal(false);

  constructor() {
    this.init();
  }

  openDialog(): void {
    this.dialogOpen.set(true);
  }

  closeDialog(): void {
    this.dialogOpen.set(false);
    if (location.hash === '#donate') {
      history.replaceState(history.state, '', location.pathname + location.search);
    }
  }

  dismissBanner(): void {
    this.setUntil(STORAGE_KEYS.dismissedUntil, DISMISS_DAYS);
    this.bannerVisible.set(false);
  }

  hideThankYou(): void {
    this.thankYouVisible.set(false);
  }

  private init(): void {
    const url = new URL(location.href);
    if (url.searchParams.has('donated')) {
      this.setUntil(STORAGE_KEYS.donatedUntil, DONATED_DAYS);
      this.thankYouVisible.set(true);
      url.searchParams.delete('donated');
      history.replaceState(history.state, '', url.pathname + url.search + url.hash);
    }

    const now = Date.now();
    const hidden =
      this.getUntil(STORAGE_KEYS.donatedUntil) > now ||
      this.getUntil(STORAGE_KEYS.dismissedUntil) > now;
    this.bannerVisible.set(!hidden && !this.thankYouVisible());

    if (location.hash === '#donate') {
      this.dialogOpen.set(true);
    }
  }

  private getUntil(key: string): number {
    try {
      return Number(localStorage.getItem(key)) || 0;
    } catch {
      return 0;
    }
  }

  private setUntil(key: string, days: number): void {
    try {
      localStorage.setItem(key, String(Date.now() + days * DAY_MS));
    } catch {
      // Private browsing or storage disabled: the banner just comes back next visit.
    }
  }
}
