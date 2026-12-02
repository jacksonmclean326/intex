import { PutObjectCommand } from '@aws-sdk/client-s3';
import { readFile } from 'node:fs/promises';
import db from '..';
import { FileClientProvider } from '../../server/clients/providers/file.pvdr';
import { locationTable, photoTable } from '../schema/core';
import type { Pillar } from '../schema/enum';
import { projectPhotoTable, projectTable } from '../schema/project';
import { userTable } from '../schema/user';
import { pageTable } from '../schema/core';
import { deleteAll } from './delete';
import { defineOptions } from './types';
import {
  ABOUT_PAGE_CONTENT_ORDER,
  ABOUT_PAGE_ROUTE,
  DEFAULT_ABOUT_PAGE_CONTENT,
} from '../../shared/about-page';
import {
  HOME_PAGE_CONTENT_ORDER,
  HOME_PAGE_ROUTE,
  type HomePageContent,
} from '../../shared/home-page';
import {
  EMPTY_PILLAR_DETAILS,
  pillarPageRoutes,
  WORK_OVERVIEW_ROUTE,
  WORK_PAGE_CONTENT_ORDER,
  type WorkOverviewContent,
} from '../../shared/work-page-content';

export const options = defineOptions({});

const homePageContent: HomePageContent = {
  quote: '“Anyone, anywhere, has the possibility to become anything.”',
  attribution: 'Elder Gerrit W. Gong',
  photoKey: '',
  photoAlt: '',
  heroPhotoKey: '',
  heroPhotoAlt: '',
  heroPhotoPositionX: 50,
  heroPhotoPositionY: 50,
  heroPhotoZoom: 50,
  heroCropVersion: 2,
  missionTitle: 'Our Mission',
  mission:
    'Solomon Rise and Care exists to serve vulnerable families and communities through our 3 pillars. Our mission is guided by gospel principles, humility, and a commitment to sustainable change, one family at a time.',
};

const workOverviewContent: WorkOverviewContent = {
  title: 'Our Work',
  intro:
    'Explore projects and businesses in the Solomon Islands and see how they support our three pillars.',
  introVideoKey: '',
  mapHeading: 'Impact Map',
  pillarsHeading: 'Our Three Pillars',
  pillars: {
    education: {
      name: 'Education',
      goal: 'Help children and young people attend school and access the resources they need to learn.',
      photoKey: '',
      photoAlt: '',
      photoPositionX: 50,
      photoPositionY: 50,
      photoZoom: 50,
    },
    basic_human_needs: {
      name: 'Basic Human Needs',
      goal: 'Improve access to clean water, safe sanitation, shelter, and food for vulnerable families.',
      photoKey: '',
      photoAlt: '',
      photoPositionX: 50,
      photoPositionY: 50,
      photoZoom: 50,
    },
    job_creation: {
      name: 'Job Creation',
      goal: 'Create meaningful work opportunities that strengthen families and support local leaders.',
      photoKey: '',
      photoAlt: '',
      photoPositionX: 50,
      photoPositionY: 50,
      photoZoom: 50,
    },
  },
};

type ProjectSeed = {
  id: string;
  name: string;
  pillar: Pillar;
  description: string;
  location: typeof locationTable.$inferInsert & { id: string };
  photo: {
    fileKey: string;
    filename: string;
    altText: string;
  };
};

// Fictional development projects with approximate town coordinates and generated photos.
const projects: ProjectSeed[] = [
  {
    id: 'ce7ef0f9-47be-4fa0-85f8-815836d3884a',
    name: 'Honiara Reading Room',
    pillar: 'education',
    description:
      'A sample community reading room with shared books and space for after-school reading groups.',
    location: {
      id: '6f70dd00-6813-4c86-9a87-d0f619ceecf0',
      name: 'Honiara',
      address: 'Honiara, Guadalcanal, Solomon Islands',
      latitude: '-9.4333',
      longitude: '159.9500',
    },
    photo: {
      fileKey: 'f640dd26-dcae-4898-bf70-f97da23c14fd',
      filename: 'honiara-reading-room.jpg',
      altText: 'Bookshelves and a woven mat in a sunlit reading room',
    },
  },
  {
    id: '24607747-7402-492d-9bd8-d88556642027',
    name: 'Auki Rainwater Collection',
    pillar: 'basic_human_needs',
    description:
      'A sample rainwater collection project with tanks and guttering for a shared community building.',
    location: {
      id: 'dcabf5d3-80cd-4d1e-9720-dc87137a189c',
      name: 'Auki',
      address: 'Auki, Malaita, Solomon Islands',
      latitude: '-8.7678',
      longitude: '160.6978',
    },
    photo: {
      fileKey: '2f3587eb-2002-43e5-bd12-ea9eda98b4bc',
      filename: 'auki-rainwater-collection.jpg',
      altText: 'Rainwater tanks and guttering beside a timber building',
    },
  },
  {
    id: '733674b3-286d-4502-b7a7-872b7748dddb',
    name: 'Gizo Boat Repair Training',
    pillar: 'job_creation',
    description:
      'A sample workshop where apprentices can practice wooden boat maintenance and learn to use common hand tools.',
    location: {
      id: 'b053d5d4-4d6a-4457-abcd-2c2a14bf3d8a',
      name: 'Gizo',
      address: 'Gizo, Ghizo, Solomon Islands',
      latitude: '-8.1030',
      longitude: '156.8419',
    },
    photo: {
      fileKey: '2e1833cd-d5b0-4662-997a-785eaa2ea8c9',
      filename: 'gizo-boat-repair-training.jpg',
      altText: 'A small wooden boat on supports in a waterfront workshop',
    },
  },
  {
    id: 'fde373bd-9124-49cd-9258-9500ac259fb8',
    name: 'Munda School Garden',
    pillar: 'education',
    description:
      'A sample school garden with raised beds for hands-on lessons in growing vegetables and caring for soil.',
    location: {
      id: '951817b4-a6ca-47c2-a131-c46f36464a9b',
      name: 'Munda',
      address: 'Munda, New Georgia, Solomon Islands',
      latitude: '-8.3280',
      longitude: '157.2665',
    },
    photo: {
      fileKey: '768b8365-7195-4070-a42b-0cc31d08e0b2',
      filename: 'munda-school-garden.jpg',
      altText: 'Raised vegetable beds beside a timber school building',
    },
  },
  {
    id: '0e709d4c-4b3a-4c06-91fd-6aa7c41bf4c2',
    name: 'Boat',
    pillar: 'job_creation',
    description: 'We built a boat.',
    location: {
      id: '951817b4-a6ca-47c2-a131-c46f36464a9b',
      name: 'Munda',
      address: 'Munda, New Georgia, Solomon Islands',
      latitude: '-8.3280',
      longitude: '157.2665',
    },
    photo: {
      fileKey: '768b8365-7195-4070-a42b-0cc31d08e0b2',
      filename: 'munda-school-garden.jpg',
      altText: 'Raised vegetable beds beside a timber school building',
    },
  },
  {
    id: '965b028b-9046-419c-a8d4-3e017a056031',
    name: 'Kirakira Produce Market Stalls',
    pillar: 'job_creation',
    description:
      'A sample market project with sheltered stalls where growers can sell produce.',
    location: {
      id: 'e0e2fedd-19ef-4970-8072-2b823f173f0b',
      name: 'Kirakira',
      address: 'Kirakira, Makira, Solomon Islands',
      latitude: '-10.4544',
      longitude: '161.9205',
    },
    photo: {
      fileKey: '3cd9b6ff-8721-48c0-a79e-523c36122059',
      filename: 'kirakira-produce-market.jpg',
      altText: 'Baskets of produce on a wooden counter under a market shelter',
    },
  },
];

async function seedProjects() {
  const { client, bucket } = FileClientProvider.provide();

  for (const { photo } of projects) {
    const body = await readFile(
      new URL(`./photos/${photo.filename}`, import.meta.url)
    );
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: photo.fileKey,
        Body: body,
        ContentType: 'image/jpeg',
      })
    );
  }

  await db.transaction(async tx => {
    await tx
      .insert(locationTable)
      .values(projects.map(({ location }) => location))
      .onConflictDoNothing({ target: locationTable.id });

    await tx
      .insert(projectTable)
      .values(
        projects.map(({ id, name, pillar, description, location }) => ({
          id,
          name,
          pillar,
          description,
          locationId: location.id,
        }))
      )
      .onConflictDoNothing({ target: projectTable.id });

    await tx
      .insert(photoTable)
      .values(
        projects.map(({ photo }) => ({
          fileKey: photo.fileKey,
          altText: photo.altText,
          // The generated fixture photos contain no people requiring consent.
          consentGiven: true,
        }))
      )
      .onConflictDoNothing({ target: photoTable.fileKey });

    await tx
      .insert(projectPhotoTable)
      .values(
        projects.map(({ id, photo }) => ({
          projectId: id,
          photoFileKey: photo.fileKey,
        }))
      )
      .onConflictDoNothing();
  });
}

export async function seed(): Promise<void> {
  await seedProjects();
  await deleteAll();

  const pageSeeds = [
    {
      route: ABOUT_PAGE_ROUTE,
      order: ABOUT_PAGE_CONTENT_ORDER,
      text: JSON.stringify(DEFAULT_ABOUT_PAGE_CONTENT),
    },
    {
      route: HOME_PAGE_ROUTE,
      order: HOME_PAGE_CONTENT_ORDER,
      text: JSON.stringify(homePageContent),
    },
    {
      route: WORK_OVERVIEW_ROUTE,
      order: WORK_PAGE_CONTENT_ORDER,
      text: JSON.stringify(workOverviewContent),
    },
    ...Object.values(pillarPageRoutes).map(route => ({
      route,
      order: WORK_PAGE_CONTENT_ORDER,
      text: JSON.stringify(EMPTY_PILLAR_DETAILS),
    })),
  ];

  for (const page of pageSeeds) {
    await db
      .insert(pageTable)
      .values(page)
      .onConflictDoUpdate({
        target: [pageTable.route, pageTable.order],
        set: { text: page.text },
      });
  }

  await db.insert(userTable).values({
    firstName: 'Jane',
    lastName: 'Doe',
    roles: ['admin'],
    cognitoSub: '1',
    email: 'jane.doe@email.com',
  });

  await db.insert(userTable).values({
    firstName: 'Billy',
    lastName: 'Joe',
    roles: ['field_operator'],
    cognitoSub: '2',
    email: 'billy.joe@email.com',
  });
}
