import { Component, computed, inject, signal } from '@angular/core';
import { TRPC_CLIENT } from '../../utils/trpc.client';
import { trpcResource } from '../../signals/trpcResource/trpcResource';
import { FormsModule } from '@angular/forms';
import { trpcResult } from '../../services/trpcResult/trpcResult';
import { MatButtonModule } from '@angular/material/button';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatInputModule } from '@angular/material/input';
import { MatCheckbox } from '@angular/material/checkbox';

@Component({
  selector: 'app-seeding',
  imports: [FormsModule, MatInputModule, MatButtonModule, MatCheckbox],
  templateUrl: './seeding.page.html',
  styleUrl: './seeding.page.scss',
})
export class SeedingPage {
  private readonly trpc = inject(TRPC_CLIENT);
  private readonly snackbar = inject(MatSnackBar);

  protected readonly optionsResource = trpcResource(
    this.trpc.seeding.getSeedOptions.mutate,
    () => null,
    { autoRefresh: true }
  );

  options = computed(() => {
    const options = this.optionsResource.value();
    if (options === undefined) return [];

    return Object.keys(options).map(key => ({
      key,
      description: options[key]?.description,
      type: options[key]?.type,
      selected: signal(false),
      stringSignal: signal(''),
    }));
  });

  protected readonly isSeedingLoading = signal(false);

  async seed() {
    this.isSeedingLoading.set(true);

    const args: Record<string, boolean | string> = {};

    for (const option of this.options().filter(option => option.selected())) {
      const value = option.type === 'boolean' ? true : option.stringSignal();
      args[option.key] = value;
    }

    const result = await trpcResult(
      this.trpc.seeding.putSeedOptions.mutate,
      args
    );

    this.isSeedingLoading.set(false);

    if (result.ok) {
      this.snackbar.open('Seeding ran successfully!', undefined, {
        duration: 3000,
      });
    } else {
      this.snackbar.open('Something went wrong :(', undefined, {
        duration: 3000,
      });
    }
  }
}
