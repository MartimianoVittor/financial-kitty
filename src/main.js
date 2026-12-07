import './presentation/styles/main.css';
import { renderApp } from './presentation/app.js';

const root = document.querySelector('#app');

if (!root) {
  throw new Error('Application root element not found.');
}

renderApp(root);
