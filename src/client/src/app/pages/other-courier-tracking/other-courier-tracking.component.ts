import { Component, OnInit } from '@angular/core';
import { environment } from 'src/environments/environment';
import {
  buildOtherCourierTrackUrl,
  CourierDocument,
  FALLBACK_COURIERS,
  getOtherCourierEntries,
  OtherCourierEntry,
} from 'src/app/utils/other-couriers';

@Component({
  selector: 'app-other-courier-tracking',
  templateUrl: './other-courier-tracking.component.html',
  styleUrls: ['./other-courier-tracking.component.scss'],
  standalone: false,
})
export class OtherCourierTrackingComponent implements OnInit {
  entries: OtherCourierEntry[] = [];
  search = '';
  loading = true;
  error = '';

  ngOnInit(): void {
    void this.loadCouriers();
  }

  async loadCouriers(): Promise<void> {
    this.loading = true;
    this.error = '';

    try {
      const response = await fetch(`${environment.adminApiUrl}/api/couriers`, { mode: 'cors' });

      if (!response.ok) {
        throw new Error(`Courier directory returned ${response.status}.`);
      }

      const data = await response.json();
      const couriers: CourierDocument[] = Array.isArray(data?.couriers) ? data.couriers : [];
      const entries = getOtherCourierEntries(couriers);

      if (!entries.length) {
        throw new Error('Courier directory is empty.');
      }

      this.entries = entries;
    } catch (err) {
      console.log({ err });
      this.entries = getOtherCourierEntries(FALLBACK_COURIERS);
      this.error =
        'The full courier directory could not be loaded. Showing the core partner tracking links.';
    } finally {
      this.loading = false;
    }
  }

  get filteredEntries(): OtherCourierEntry[] {
    const query = this.search.trim().toLowerCase();

    if (!query) {
      return this.entries;
    }

    return this.entries.filter(entry =>
      `${entry.name} ${entry.description}`.toLowerCase().includes(query)
    );
  }

  track(entry: OtherCourierEntry): void {
    const url = buildOtherCourierTrackUrl(entry, entry.awb, environment.adminApiUrl);

    if (!url) {
      return;
    }

    window.open(url, '_blank', 'noopener,noreferrer');
  }

  clearSearch(): void {
    this.search = '';
  }
}
