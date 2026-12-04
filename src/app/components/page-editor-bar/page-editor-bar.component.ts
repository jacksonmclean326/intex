// This bar keeps the preview, cancel, and save actions together while editing a page.
import { Component, input, model, output } from '@angular/core';
import { MatButton } from '@angular/material/button';

@Component({
  selector: 'app-page-editor-bar',
  imports: [MatButton],
  styleUrl: '../../styles/_page-editor.scss',
  template: `
    <section class="editor-bar" [attr.aria-label]="pageName() + ' editing'">
      @if (!editing()) {
        <p>{{ pageName() }} page content</p>
        <button
          matButton="filled"
          type="button"
          [disabled]="!ready()"
          (click)="edit.emit()">
          Edit page
        </button>
        @if (loadFailed()) {
          <button matButton type="button" (click)="retry.emit()">
            Retry loading content
          </button>
        }
      } @else {
        <p>{{ preview() ? 'Previewing changes' : 'Editing ' + pageName() }}</p>
        @if (preview()) {
          <button
            matButton
            type="button"
            [disabled]="busy()"
            (click)="preview.set(false)">
            Back to editing
          </button>
        } @else {
          <button
            matButton
            type="button"
            [disabled]="busy()"
            (click)="preview.set(true)">
            Preview
          </button>
          <button
            matButton
            type="button"
            [disabled]="busy()"
            (click)="cancelEdit.emit()">
            Cancel
          </button>
        }
        <button
          matButton="filled"
          type="button"
          [disabled]="busy()"
          (click)="save.emit()">
          {{ saving() ? 'Saving…' : 'Save changes' }}
        </button>
      }
    </section>
  `,
})
export class PageEditorBarComponent {
  readonly pageName = input.required<string>();
  readonly editing = input(false);
  readonly preview = model(false);
  readonly ready = input(false);
  readonly loadFailed = input(false);
  readonly busy = input(false);
  readonly saving = input(false);
  readonly edit = output();
  readonly cancelEdit = output();
  readonly save = output();
  readonly retry = output();
}
