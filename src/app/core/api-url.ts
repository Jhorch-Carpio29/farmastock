import { InjectionToken } from '@angular/core';

/** URL base de la API: mismo host que la web, puerto 3000 (local y Docker Compose). */
export const API_URL = new InjectionToken<string>('API_URL', {
  providedIn: 'root',
  factory: () => `${window.location.protocol}//${window.location.hostname}:3000`,
});
