import { RouterOutlet } from '@angular/router';
import { Component } from '@angular/core';
import { ByuFooterComponent } from '../../components/system/byu-footer/byu-footer.component';
import {
  ByuHeaderComponent,
  HeaderConfig,
} from '../../components/system/byu-header/byu-header.component';

@Component({
  selector: 'app-default-layout',
  imports: [RouterOutlet, ByuHeaderComponent, ByuFooterComponent],
  templateUrl: './default.layout.html',
  styleUrl: './default.layout.scss',
})
export class DefaultLayout {
  readonly headerConfig: HeaderConfig = {
    title: 'FHSS Starter App',
    menu: [{ text: 'Home', path: '/' }],
  };
}
