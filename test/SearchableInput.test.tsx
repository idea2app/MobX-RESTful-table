import assert from 'node:assert/strict';
import { it, mock } from 'node:test';

import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { MockIntersectionObserver } from './setup';
import { SearchableInput } from '../source/SearchableInput';
import { createListStore, translator } from './helper';

const commonProps = {
  store: createListStore(),
  translator,
  labelKey: 'name' as const,
  valueKey: 'id' as const,
  name: 'topics',
};

it('renders selected options as badges and a hidden input', () => {
  const { container } = render(
    <SearchableInput
      {...commonProps}
      value={[
        { label: 'React', value: '1' },
        { label: 'MobX', value: '2' },
      ]}
    />,
  );
  const group = container.querySelector('.input-group') as HTMLElement,
    badgeArea = container.querySelector('.input-group-text') as HTMLElement,
    badgeBar = badgeArea.querySelector('ul') as HTMLUListElement,
    search = screen.getByRole('searchbox'),
    hidden = container.querySelector('input[type="hidden"][name="topics"]') as HTMLInputElement,
    badges = container.querySelectorAll('.badge');

  assert.ok(group.classList.contains('position-relative'));
  assert.equal(badges.length, 2);
  assert.equal(badges[0].textContent, 'React');
  assert.equal(badges[1].textContent, 'MobX');
  assert.equal(badgeArea.style.maxWidth, '70%');
  assert.equal(badgeArea.style.overflowX, 'auto');
  assert.ok(badgeBar.classList.contains('flex-nowrap'));
  assert.ok(badgeBar.classList.contains('w-max'));

  assert.deepEqual(JSON.parse(hidden.value), ['1', '2']);
  assert.ok(search.classList.contains('form-control'));
});

it('hides the delete buttons for read-only or disabled inputs', () => {
  const readOnly = render(
    <SearchableInput {...commonProps} readOnly value={[{ label: 'React', value: '1' }]} />,
  );
  const readOnlyInput = screen.getByRole('searchbox') as HTMLInputElement;

  assert.equal(readOnly.container.querySelector('.btn-close'), null);
  assert.ok(readOnlyInput.readOnly);

  readOnly.unmount();

  const disabled = render(
    <SearchableInput {...commonProps} disabled value={[{ label: 'React', value: '1' }]} />,
  );
  const disabledInput = screen.getByRole('searchbox') as HTMLInputElement;

  assert.equal(disabled.container.querySelector('.btn-close'), null);
  assert.ok(disabledInput.disabled);
});

it('renders the given input type and states', () => {
  const { container } = render(
    <SearchableInput {...commonProps} type="text" placeholder="Search" required disabled />,
  );
  const input = screen.getByPlaceholderText('Search') as HTMLInputElement;

  assert.equal(input.type, 'text');
  assert.ok(input.required);
  assert.ok(input.disabled);
  assert.ok(container.querySelector('input[type="hidden"][name="topics"]'));
});

it('renders a closed creation dialog when fields are configured', () => {
  const { container } = render(
    <SearchableInput {...commonProps} fields={[{ key: 'name', required: true }]} />,
  );
  const dialog = container.querySelector('dialog') as HTMLDialogElement;

  assert.equal(dialog.hasAttribute('open'), false);
  assert.equal(dialog.querySelector('form'), null);
});

it('removes a selected option through its close button', () => {
  const onChange = mock.fn();

  const { container } = render(
    <SearchableInput
      {...commonProps}
      defaultValue={[
        { label: 'React', value: '1' },
        { label: 'MobX', value: '2' },
      ]}
      onChange={onChange}
    />,
  );
  fireEvent.click(screen.getAllByLabelText('Close')[0]);

  assert.ok(!screen.queryByText('React'));
  assert.ok(screen.getByText('MobX'));

  const hidden = container.querySelector('input[type="hidden"][name="topics"]') as HTMLInputElement;

  assert.deepEqual(JSON.parse(hidden.value), ['2']);
  assert.deepEqual(onChange.mock.calls[0].arguments[0], [{ label: 'MobX', value: '2' }]);
});

it('renders a translucent flush list with creation first and selectable results', async () => {
  const store = createListStore<{ id: string; name: string }>({
    allItems: [{ id: '1', name: 'React' }],
  });
  const { container } = render(
    <SearchableInput
      {...commonProps}
      store={store}
      filter={{ name: 'Re' }}
      fields={[{ key: 'name' }]}
    />,
  );
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Re' } });
  await screen.findByRole('button', { name: '+ Re' }, { timeout: 3000 });

  const card = container.querySelector('.card-translucent') as HTMLElement;
  const list = card.querySelector('.list-group-flush') as HTMLElement;
  const options = list.querySelectorAll<HTMLButtonElement>('.list-group-item');

  assert.ok(card.classList.contains('input-group-ignore'));
  assert.ok(card.classList.contains('min-w-100'));
  assert.equal(list.style.getPropertyValue('--bs-list-group-bg'), 'transparent');
  assert.equal(options[0].textContent, '+ Re');
  assert.ok([...options].every(item => item.classList.contains('list-group-item-action')));

  fireEvent.click(options[0]);
  await waitFor(() => assert.ok(container.querySelector('dialog[open] form')));
  assert.equal(container.querySelector('.input-group > dialog:not(.input-group-ignore)'), null);
  assert.equal(store.currentOne?.name, 'Re');
  fireEvent.click(screen.getByRole('button', { name: 'React' }));
  const hidden = container.querySelector('input[type="hidden"][name="topics"]') as HTMLInputElement;
  assert.deepEqual(JSON.parse(hidden.value), ['1']);
});

it('shows a disabled Placeholder item during loading and preserves custom results', async () => {
  const store = createListStore({
    getList: async () => {
      store.downloading = 1;
      return [];
    },
  });
  const { container } = render(
    <SearchableInput
      {...commonProps}
      store={store}
      fields={[{ key: 'name' }]}
      filter={{ name: 'React' }}
      renderList={() => <div data-testid="custom-results">Custom result</div>}
    />,
  );
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'React' } });

  const loading = (await screen.findByRole(
    'button',
    { name: 'Loading' },
    { timeout: 3000 },
  )) as HTMLButtonElement;
  assert.ok(loading.disabled);
  assert.ok(loading.classList.contains('list-group-item-action'));
  assert.ok(loading.querySelector('.placeholder-glow .placeholder'));
  assert.ok(container.querySelector('.list-group-flush [data-testid="custom-results"]'));
  assert.equal(container.querySelector('.spinner-border'), null);
  assert.equal(
    container.querySelector('.list-group-flush')?.firstElementChild?.textContent,
    '+ React',
  );
});

it('requests more search results at the actual bottom edge', async () => {
  const getList = mock.fn(async () => []);
  const store = createListStore({
    allItems: [{ id: '1', name: 'React' }],
    noMore: false,
    getList,
  });
  render(<SearchableInput {...commonProps} store={store} />);

  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Re' } });
  await screen.findByRole('button', { name: 'React' }, { timeout: 3000 });
  await waitFor(() => assert.equal(getList.mock.callCount(), 1));

  const bottom = MockIntersectionObserver.instances.at(-1)!;
  assert.equal(bottom.rootMargin, '0px 0px 1px 0px');
  bottom.trigger(false);
  assert.equal(getList.mock.callCount(), 1);
  bottom.trigger(true);
  await waitFor(() => assert.equal(getList.mock.callCount(), 2));
});
