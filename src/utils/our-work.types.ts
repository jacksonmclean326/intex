// Public Our Work records used by the map and project cards.
import type { Pillar } from '../db/schema/enum';

export type WorkPhoto = {
  fileKey: string;
  altText: string;
};

export type ImpactPoint = {
  id: string;
  projectId: string;
  name: string;
  pillar: Pillar;
  description: string;
  kind: 'project' | 'business';
  locationName: string;
  address: string;
  latitude: number;
  longitude: number;
  photo?: WorkPhoto;
};
