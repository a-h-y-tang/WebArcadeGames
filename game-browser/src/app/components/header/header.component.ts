import { Component, inject } from '@angular/core';
import { DonateService } from '../../donate/donate.service';

@Component({
  selector: 'app-header',
  standalone: true,
  template: `
    <header class="bg-gradient-to-r from-primary-500 to-primary-700 text-white py-8 shadow-lg">
      <div class="max-w-7xl mx-auto px-4 row">
        <div>
          <h1 class="text-4xl font-bold mb-2">WholesomeFun</h1>
          <p class="text-lg text-primary-50">Free games. No ads. No tracking. Just clean fun.</p>
        </div>
        <button type="button" class="support" (click)="donate.openDialog()">Support us</button>
      </div>
    </header>
  `,
  styles: [
    `
      .row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 16px;
      }
      .support {
        font: inherit;
        font-weight: 600;
        padding: 9px 18px;
        color: #fff;
        background: rgba(255, 255, 255, 0.16);
        border: 1px solid rgba(255, 255, 255, 0.6);
        border-radius: 999px;
        cursor: pointer;
      }
      .support:hover {
        background: rgba(255, 255, 255, 0.28);
      }
      .support:focus-visible {
        outline: 3px solid #fff;
        outline-offset: 2px;
      }
    `,
  ],
})
export class HeaderComponent {
  protected readonly donate = inject(DonateService);
}
