import { computed, inject, signal } from '@angular/core';
import { z } from 'zod';
import {
  workPageSaveSchema,
  type WorkPageRoute,
  type WorkPageSave,
} from '../../../shared/work-page-content';
import { AuthService } from '../../services/auth/auth.service';
import { fetchResult } from '../../services/fetchResult/fetchResult';
import { trpcResult } from '../../services/trpcResult/trpcResult';
import { trpcResource } from '../../signals/trpcResource/trpcResource';
import { TRPC_CLIENT } from '../../utils/trpc.client';

export function createWorkPageEditor(route: () => WorkPageRoute | undefined) {
  const trpc = inject(TRPC_CLIENT);
  const auth = inject(AuthService);
  const resource = trpcResource(
    trpc.public.getPageInfo.mutate,
    () => {
      const activeRoute = route();
      return activeRoute ? { route: activeRoute } : undefined;
    },
    { autoRefresh: true }
  );
  const canEdit = computed(() => auth.roles().has('admin') && !!route());
  const editing = signal(false);
  const preview = signal(false);
  const saving = signal(false);
  const uploading = signal(false);
  const uploadingFileName = signal('');
  const uploadedFileNames = signal<Record<string, string>>({});
  const error = signal('');
  const busy = computed(() => saving() || uploading());
  const showEditor = computed(() => canEdit() && editing() && !preview());
  const showDraft = computed(() => canEdit() && editing() && preview());

  const cancel = () => {
    editing.set(false);
    preview.set(false);
    error.set('');
  };

  const start = () => {
    error.set('');
    editing.set(true);
    preview.set(false);
  };

  const save = async (payload: WorkPageSave) => {
    if (!canEdit() || !editing() || busy() || payload.route !== route()) return;
    const validated = workPageSaveSchema.safeParse(payload);
    if (!validated.success) {
      error.set(
        'Check that required fields and image descriptions are filled in.'
      );
      return;
    }
    saving.set(true);
    error.set('');
    try {
      const result = await trpcResult(
        trpc.admin.saveWorkPage.mutate,
        validated.data
      );
      if (route() !== payload.route) return;
      if (!result.ok) {
        error.set('Could not save changes. Please try again.');
        return;
      }
      const refreshed = await resource.refresh();
      if (route() !== payload.route) return;
      cancel();
      if (!refreshed)
        error.set('Changes were saved. Refresh the page to see them.');
    } finally {
      saving.set(false);
    }
  };

  const upload = async (
    event: Event,
    onUploaded: (fileKey: string) => void
  ) => {
    if (
      !canEdit() ||
      !editing() ||
      busy() ||
      !(event.target instanceof HTMLInputElement)
    )
      return;
    const file = event.target.files?.item(0);
    event.target.value = '';
    if (!file) return;
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
      file.size > 5_000_000
    ) {
      error.set('Choose a JPG, PNG, or WebP image up to 5 MB.');
      return;
    }

    const activeRoute = route();
    uploading.set(true);
    uploadingFileName.set(file.name);
    error.set('');
    try {
      const token = await auth.accessToken();
      if (!token) {
        error.set('Sign in again to upload an image.');
        return;
      }

      const body = new FormData();
      body.append('file', file);
      const result = await fetchResult('/api/files', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body,
      });
      if (!result.ok) throw new Error('Upload failed');
      const parsed = z
        .uuid()
        .safeParse((await result.value.text()).trim().replace(/^"|"$/g, ''));
      if (!parsed.success) throw new Error('Invalid image key');
      if (editing() && route() === activeRoute) {
        uploadedFileNames.update(names => ({
          ...names,
          [parsed.data]: file.name,
        }));
        onUploaded(parsed.data);
      }
    } catch {
      if (route() === activeRoute)
        error.set('Could not upload the image. Please try again.');
    } finally {
      uploading.set(false);
      uploadingFileName.set('');
    }
  };

  const uploadVideo = async (
    event: Event,
    onUploaded: (fileKey: string) => void
  ) => {
    if (
      !canEdit() ||
      !editing() ||
      busy() ||
      !(event.target instanceof HTMLInputElement)
    )
      return;
    const file = event.target.files?.item(0);
    event.target.value = '';
    if (!file) return;
    if (file.type !== 'video/mp4' || file.size > 50_000_000) {
      error.set('Choose an MP4 video up to 50 MB.');
      return;
    }

    const activeRoute = route();
    uploading.set(true);
    uploadingFileName.set(file.name);
    error.set('');
    try {
      const token = await auth.accessToken();
      if (!token) {
        error.set('Sign in again to upload a video.');
        return;
      }

      const body = new FormData();
      body.append('file', file);
      const result = await fetchResult('/api/files', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body,
      });
      if (!result.ok) throw new Error('Upload failed');
      const parsed = z
        .uuid()
        .safeParse((await result.value.text()).trim().replace(/^"|"$/g, ''));
      if (!parsed.success) throw new Error('Invalid video key');
      if (editing() && route() === activeRoute) {
        uploadedFileNames.update(names => ({
          ...names,
          [parsed.data]: file.name,
        }));
        onUploaded(parsed.data);
      }
    } catch {
      if (route() === activeRoute)
        error.set('Could not upload the video. Please try again.');
    } finally {
      uploading.set(false);
      uploadingFileName.set('');
    }
  };

  return {
    resource,
    canEdit,
    editing,
    preview,
    saving,
    uploading,
    uploadingFileName,
    uploadedFileNames,
    error,
    busy,
    showEditor,
    showDraft,
    start,
    cancel,
    save,
    upload,
    uploadVideo,
  };
}

export function pageImageUrl(fileKey: string) {
  return '/api/files/' + encodeURIComponent(fileKey);
}
