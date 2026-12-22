import { Component, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { DonateService } from './donate.service';
import {
  DEFAULT_AMOUNT,
  DONATION_LINKS,
  Frequency,
  SUGGESTED_AMOUNTS,
  SuggestedAmount,
} from './donate.config';

type AmountChoice = SuggestedAmount | 'other';

@Component({
  selector: 'app-donate-dialog',
  standalone: true,
  template: `
    <dialog
      #dlg
      aria-labelledby="donate-dialog-title"
      (close)="donate.closeDialog()"
      (click)="onBackdropClick($event)"
    >
      <div class="panel">
        <div class="head">
          <h2 id="donate-dialog-title">Support WholesomeFun</h2>
          <button type="button" class="close" aria-label="Close" (click)="dlg.close()">&times;</button>
        </div>

        <p class="why">
          WholesomeFun has no ads, no tracking and no paywalls. Gifts from families like yours
          pay for hosting and time spent making new games.
        </p>

        <fieldset class="freq">
          <legend class="sr-only">How often</legend>
          @for (f of frequencies; track f.value) {
            <label class="chip" [class.on]="frequency() === f.value">
              <input
                type="radio"
                name="donate-frequency"
                [value]="f.value"
                [checked]="frequency() === f.value"
                (change)="setFrequency(f.value)"
              />
              {{ f.label }}
            </label>
          }
        </fieldset>

        <fieldset class="amounts">
          <legend class="sr-only">Amount</legend>
          @for (a of amounts; track a) {
            <label class="chip" [class.on]="amount() === a">
              <input
                type="radio"
                name="donate-amount"
                [value]="a"
                [checked]="amount() === a"
                (change)="amount.set(a)"
              />
              {{ '$' + a }}
            </label>
          }
          @if (frequency() === 'once') {
            <label class="chip" [class.on]="amount() === 'other'">
              <input
                type="radio"
                name="donate-amount"
                value="other"
                [checked]="amount() === 'other'"
                (change)="amount.set('other')"
              />
              Other
            </label>
          }
        </fieldset>

        <a class="give" [href]="href()">{{ giveLabel() }}</a>

        <p class="small">
          WholesomeFun is run by one person, not a registered charity, so gifts are not
          tax-deductible. Payments are handled securely by Stripe; we never see your card details.
          <a [href]="links.portal">Manage or cancel a monthly gift</a>.
        </p>
      </div>
    </dialog>
  `,
  styles: [
    `
      dialog {
        width: min(440px, calc(100vw - 24px));
        max-height: calc(100dvh - 24px);
        margin: auto;
        padding: 0;
        border: 0;
        border-radius: 18px;
        box-shadow: 0 24px 48px -12px rgba(16, 24, 40, 0.35);
        color: #1f2937;
      }
      dialog::backdrop {
        background: rgba(15, 23, 42, 0.55);
      }
      .panel {
        padding: 22px 22px 18px;
      }
      .head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 8px;
      }
      h2 {
        margin: 0;
        font-size: 1.35rem;
        font-weight: 700;
      }
      .close {
        font-size: 1.6rem;
        line-height: 1;
        width: 36px;
        height: 36px;
        border: 0;
        border-radius: 999px;
        background: #f3f4f6;
        color: #374151;
        cursor: pointer;
      }
      .why {
        margin: 0 0 16px;
        font-size: 0.925rem;
        color: #4b5563;
      }
      fieldset {
        border: 0;
        margin: 0 0 12px;
        padding: 0;
        display: grid;
        gap: 8px;
      }
      .freq {
        grid-template-columns: 1fr 1fr;
      }
      .amounts {
        grid-template-columns: repeat(auto-fit, minmax(64px, 1fr));
      }
      .chip {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 10px 8px;
        font-weight: 600;
        border: 2px solid #d1d5db;
        border-radius: 10px;
        cursor: pointer;
        user-select: none;
      }
      .chip.on {
        border-color: #059669;
        background: #ecfdf5;
        color: #065f46;
      }
      .chip input {
        position: absolute;
        inset: 0;
        opacity: 0;
        margin: 0;
        cursor: pointer;
      }
      .chip:has(input:focus-visible) {
        outline: 3px solid #818cf8;
        outline-offset: 2px;
      }
      .give {
        display: block;
        margin: 16px 0 14px;
        padding: 13px 16px;
        text-align: center;
        font-size: 1.05rem;
        font-weight: 700;
        color: #fff;
        background: #059669;
        border-radius: 12px;
        text-decoration: none;
      }
      .give:hover {
        background: #047857;
      }
      .give:focus-visible,
      .close:focus-visible {
        outline: 3px solid #818cf8;
        outline-offset: 2px;
      }
      .small {
        margin: 0;
        font-size: 0.8rem;
        line-height: 1.5;
        color: #6b7280;
      }
      .small a {
        color: #4338ca;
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
export class DonateDialogComponent {
  protected readonly donate = inject(DonateService);
  protected readonly links = DONATION_LINKS;
  protected readonly amounts = SUGGESTED_AMOUNTS;
  protected readonly frequencies: { value: Frequency; label: string }[] = [
    { value: 'once', label: 'One-time' },
    { value: 'monthly', label: 'Monthly' },
  ];

  protected readonly frequency = signal<Frequency>('once');
  protected readonly amount = signal<AmountChoice>(DEFAULT_AMOUNT);

  protected readonly href = computed(() => {
    const a = this.amount();
    return a === 'other' ? this.links.custom : this.links[this.frequency()][a];
  });

  protected readonly giveLabel = computed(() => {
    const a = this.amount();
    if (a === 'other') return 'Give another amount';
    return this.frequency() === 'monthly' ? `Give $${a} monthly` : `Give $${a}`;
  });

  private readonly dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');

  constructor() {
    effect(() => {
      const el = this.dlg().nativeElement;
      if (this.donate.dialogOpen() && !el.open) el.showModal();
      if (!this.donate.dialogOpen() && el.open) el.close();
    });
  }

  protected setFrequency(f: Frequency): void {
    this.frequency.set(f);
    // Stripe has no custom-amount recurring link, so "Other" is one-time only.
    if (f === 'monthly' && this.amount() === 'other') this.amount.set(DEFAULT_AMOUNT);
  }

  protected onBackdropClick(event: MouseEvent): void {
    // A click on the dialog element itself (not its content) is a click on the backdrop.
    if (event.target === this.dlg().nativeElement) this.dlg().nativeElement.close();
  }
}
