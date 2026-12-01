// fhss-synced-file

import { CanMatchFn } from '@angular/router';
import type { Feature } from '../../../../features';
import { inject } from '@angular/core';
import { FeatureService } from '../../../services/feature/feature.service';

/**
 * Creates a route guard that checks if a specific feature is enabled.
 *
 * implementsFeature - The feature to check for availability
 */
export const featureMatch: (implementsFeature: Feature) => CanMatchFn =
  (implementsFeature: Feature) => async () => {
    const featureService = inject(FeatureService);

    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    return (await featureService.ready())[implementsFeature] ?? false;
  };
