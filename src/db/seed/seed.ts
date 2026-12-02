import { PutObjectCommand } from '@aws-sdk/client-s3';
import { readFile } from 'node:fs/promises';
import db from '..';
import { FileClientProvider } from '../../server/clients/providers/file.pvdr';
import {
  inquiryTable,
  locationTable,
  pageTable,
  photoTable,
} from '../schema/core';
import type { Pillar } from '../schema/enum';
import {
  benefittedEmployeeTable,
  fieldEntryEmployeeTable,
  fieldEntryPhotoTable,
  fieldEntryTable,
  projectEmployeeTable,
  projectPhotoTable,
  projectTable,
} from '../schema/project';
import { userTable } from '../schema/user';
import {
  adminSubject,
  fieldOperatorSubject,
  inquiries,
  users,
} from './admin-fixtures';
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
  missionTitle: 'Our Mission',
  mission:
    'Solomon Rise and Care exists to serve vulnerable families and communities through our 3 pillars. Our mission is guided by gospel principles, humility, and a commitment to sustainable change, one family at a time.',
};

const workOverviewContent: WorkOverviewContent = {
  title: 'Our Work',
  intro:
    'Explore projects and businesses in the Solomon Islands and see how they support our three pillars.',
  mapHeading: 'Impact Map',
  pillarsHeading: 'Our Three Pillars',
  pillars: {
    education: {
      name: 'Education',
      goal: 'Help children and young people attend school and access the resources they need to learn.',
      photoKey: '',
      photoAlt: '',
    },
    basic_human_needs: {
      name: 'Basic Human Needs',
      goal: 'Improve access to clean water, safe sanitation, shelter, and food for vulnerable families.',
      photoKey: '',
      photoAlt: '',
    },
    job_creation: {
      name: 'Job Creation',
      goal: 'Create meaningful work opportunities that strengthen families and support local leaders.',
      photoKey: '',
      photoAlt: '',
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
  report?: Pick<
    typeof fieldEntryTable.$inferInsert,
    | 'dateOfEntry'
    | 'entryType'
    | 'peopleServed'
    | 'hours'
    | 'monthly_revenue'
    | 'note'
    | 'review_status'
  > & { id: string };
  employee?: typeof benefittedEmployeeTable.$inferInsert & { id: string };
};

// Fictional development projects with approximate town coordinates and generated photos.
const projects: ProjectSeed[] = [
  {
    id: 'ce7ef0f9-47be-4fa0-85f8-815836d3884a',
    report: {
      id: '50cad2dd-69b2-47c8-8e56-7d39f334281a',
      entryType: 'story',
      dateOfEntry: new Date('2026-11-18T01:00:00Z'),
      peopleServed: 24,
      hours: 4,
      review_status: 'approved',
      note: 'The first after-school reading group tried paired reading and asked to meet again next week.',
    },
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
    report: {
      id: 'f6e7cfb1-a7e5-4ac3-adcc-487e773ca683',
      entryType: 'people_served',
      dateOfEntry: new Date('2026-11-20T00:30:00Z'),
      peopleServed: 36,
      hours: 6,
      review_status: 'approved',
      note: 'The team checked the tank fittings and showed nearby households how to clean the first-flush diverter.',
    },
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
    report: {
      id: 'aa9e05a4-42bc-4a11-b282-a72a41aa0ed5',
      entryType: 'business_metrics',
      dateOfEntry: new Date('2026-11-24T02:00:00Z'),
      peopleServed: 8,
      hours: 12,
      monthly_revenue: 4200,
      review_status: 'approved',
      note: 'The workshop recorded its first month of repair jobs and tracked apprentice hours.',
    },
    employee: {
      id: '49ebfb8b-fc3f-4c18-94c2-33a42e8897cd',
      firstName: 'Taylor',
      lastName: 'Reed',
    },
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
    report: {
      id: '3d90abdd-bbae-4553-ae14-b1238cf834d6',
      entryType: 'visit',
      dateOfEntry: new Date('2026-11-26T00:00:00Z'),
      hours: 3,
      review_status: 'pending',
      note: 'The teacher showed where the next garden beds could go. Attendance still needs to be confirmed.',
    },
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
    report: {
      id: 'e36fd14a-f6ba-4175-b537-f35550021ebc',
      entryType: 'business_metrics',
      dateOfEntry: new Date('2026-11-27T03:00:00Z'),
      monthly_revenue: 1800,
      review_status: 'rejected',
      note: 'The submitted revenue total includes sales from the previous month. A corrected report was requested.',
    },
    employee: {
      id: '6672d3af-ed84-4336-a0c2-298254b1a1c3',
      firstName: 'Jamie',
      lastName: 'Lane',
    },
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

export async function seed(): Promise<void> {
  const { client, bucket } = FileClientProvider.provide();
  const locations = [
    ...new Map(
      projects.map(({ location }) => [location.id, location])
    ).values(),
  ];
  const photos = [
    ...new Map(projects.map(({ photo }) => [photo.fileKey, photo])).values(),
  ];

  for (const photo of photos) {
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
    await deleteAll(tx);

    const seededUsers = await tx
      .insert(userTable)
      .values(users)
      .returning({ id: userTable.id, cognitoSub: userTable.cognitoSub });
    const fieldOperator = seededUsers.find(
      user => user.cognitoSub === fieldOperatorSubject
    );
    const reviewer = seededUsers.find(user => user.cognitoSub === adminSubject);
    if (!fieldOperator || !reviewer) {
      throw new Error(
        'Could not find the demo field operator or reviewer after seeding users.'
      );
    }

    await tx.insert(inquiryTable).values(inquiries);

    await tx.insert(pageTable).values([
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
    ]);

    await tx.insert(locationTable).values(locations);

    await tx.insert(projectTable).values(
      projects.map(({ id, name, pillar, description, location }) => ({
        id,
        name,
        pillar,
        description,
        locationId: location.id,
      }))
    );

    await tx.insert(photoTable).values(
      photos.map(photo => ({
        fileKey: photo.fileKey,
        altText: photo.altText,
        // The generated fixture photos contain no people requiring consent.
        consentGiven: true,
      }))
    );

    await tx.insert(projectPhotoTable).values(
      projects.map(({ id, photo }) => ({
        projectId: id,
        photoFileKey: photo.fileKey,
      }))
    );

    for (const project of projects) {
      const { id: projectId, report, employee } = project;
      if (!report) continue;
      await tx.insert(fieldEntryTable).values({
        ...report,
        projectId,
        fieldOperatorId: fieldOperator.id,
        pillar: project.pillar,
        locationId: project.location.id,
        reviewerId:
          report.review_status === 'approved' ||
          report.review_status === 'rejected'
            ? reviewer.id
            : null,
      });
      await tx.insert(fieldEntryPhotoTable).values({
        fieldEntryId: report.id,
        photoFileKey: project.photo.fileKey,
      });

      if (!employee) continue;
      await tx.insert(benefittedEmployeeTable).values(employee);
      await tx
        .insert(projectEmployeeTable)
        .values({ projectId, employeeId: employee.id });
      await tx
        .insert(fieldEntryEmployeeTable)
        .values({ fieldEntryId: report.id, employeeId: employee.id });
    }
  });
}
