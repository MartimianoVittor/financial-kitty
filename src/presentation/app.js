export function renderApp(root) {
  const main = document.createElement('main');
  const heading = document.createElement('h1');

  heading.textContent = 'Financial Kitty';

  main.append(heading);
  root.replaceChildren(main);
}
