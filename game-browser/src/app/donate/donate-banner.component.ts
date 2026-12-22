import { Component, inject } from '@angular/core';
import { DonateService } from './donate.service';

@Component({
  selector: 'app-donate-banner',
  standalone: true,
  template: `
    @if (donate.thankYouVisible()) {
      <div class="appeal thanks" role="status">
        <p class="text">
          <strong>Thank you for supporting WholesomeFun!</strong>
          Your gift helps keep these games free and ad-free for families everywhere.
        </p>
        <div class="actions">
          <button type="button" class="later" (click)="donate.hideThankYou()">Close</button>
        </div>
      </div>
    } @else if (donate.bannerVisible()) {
      <section class="appeal" role="region" aria-labelledby="donate-banner-title">
        <h2 id="donate-banner-title" class="sr-only">Support WholesomeFun</h2>
        <p class="text">
          <strong>WholesomeFun is free, ad-free and family-friendly, built by one person.</strong>
          If these games have brought your family some joy, would you help keep them online?
          Even $3 helps.
        </p>
        <div class="actions">
          <button type="button" class="give" (click)="donate.openDialog()">Support WholesomeFun</button>
          <button type="button" class="later" (click)="donate.dismissBanner()">Maybe later</button>
        </div>
      </section>
    }
  `,
  styles: [
    `
      :host {
        display: block;
      }
      .appeal {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 12px 24px;
        margin-bottom: 24px;
        padding: 16px 20px;
        background: #fffbeb;
        border: 1px solid #fcd34d;
        border-radius: 14px;
        color: #422006;
      }
      .appeal.thanks {
        background: #ecfdf5;
        border-color: #6ee7b7;
        color: #064e3b;
      }
      .text {
        flex: 1 1 320px;
        margin: 0;
        font-size: 0.975rem;
        line-height: 1.55;
      }
      .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
      }
      button {
        font: inherit;
        font-weight: 600;
        font-size: 0.925rem;
        padding: 9px 16px;
        border-radius: 10px;
        cursor: pointer;
      }
      .give {
        color: #fff;
        background: #059669;
        border: 0;
      }
      .give:hover {
        background: #047857;
      }
      .later {
        color: inherit;
        background: transparent;
        border: 1px solid currentColor;
      }
      button:focus-visible {
        outline: 3px solid #818cf8;
        outline-offset: 2px;
      }
      .sr-only {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip: rect(0 0 0 0);
        white-space: nowrap;
      }
    `,
  ],
})
export class DonateBannerComponent {
  protected readonly donate = inject(DonateService);
}
