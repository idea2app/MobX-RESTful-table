import { debounce } from 'lodash';
import { observable } from 'mobx';
import { observer } from 'mobx-react';
import { FormComponent, FormComponentProps } from 'mobx-react-helper';
import { DataObject, Filter } from 'mobx-restful';
import { CSSProperties, FocusEvent } from 'react';
import {
  Card,
  FormControl,
  InputGroup,
  InputGroupText,
  ListGroup,
  ListGroupItem,
  Placeholder,
} from 'idea-react';
import { Second } from 'web-utility';

import { BadgeBar } from './BadgeBar';
import { TextInputType } from './BadgeInput';
import { RestFormProps } from './RestForm';
import { RestFormModal } from './RestFormModal';
import { ScrollList, ScrollListProps } from './ScrollList';

export type OptionData = Record<'label' | 'value', string>;

export type SearchableInputProps<D extends DataObject, F extends Filter<D> = Filter<D>> = Omit<
  ScrollListProps<D, F>,
  'id' | 'defaultValue' | 'onChange' | 'defaultData' | 'renderList'
> &
  FormComponentProps<OptionData[]> &
  Omit<RestFormProps<D, F>, 'defaultValue' | 'onChange' | 'fields'> & {
    translator: RestFormProps<D, F>['translator'] & ScrollListProps<D, F>['translator'];
    fields?: RestFormProps<D, F>['fields'];
    labelKey: keyof D;
    valueKey: keyof D;
    renderList?: ScrollListProps<D, F>['renderList'];
    type?: TextInputType;
    multiple?: boolean;
  };

@observer
export class SearchableInput<
  D extends DataObject,
  F extends Filter<D> = Filter<D>,
> extends FormComponent<SearchableInputProps<D, F>> {
  static readonly displayName = 'SearchableInput';

  @observable
  accessor filter = this.props.filter || ({} as F);

  @observable
  accessor listShown = false;

  search = debounce(async (value: string) => {
    const { store, labelKey } = this.props;

    value = value.trim();

    this.filter = { ...this.filter, [labelKey]: value || undefined };

    if (store.downloading < 1)
      if (value) {
        if (!this.listShown) this.listShown = true;
        else await store.getList(this.filter, 1);
      } else {
        this.listShown = false;
        store.clearList();
      }
  }, Second);

  add = (label: string, value: string) => {
    const selectedOptions = this.value || [];

    if (selectedOptions.find(({ value: v }) => v === value)) return;

    this.innerValue = [...selectedOptions, { label, value }];

    if (!this.props.multiple) this.listShown = false;
  };

  delete = (index: number) =>
    (this.innerValue = [
      ...(this.value || []).slice(0, index),
      ...(this.value || []).slice(index + 1),
    ]);

  handleBlur = ({ target, relatedTarget }: FocusEvent<HTMLElement>) => {
    if (target.parentElement !== relatedTarget?.parentElement) this.listShown = false;
  };

  renderList: ScrollListProps<D, F>['renderList'] = allItems =>
    allItems.map(data => {
      const { labelKey, valueKey } = this.observedProps;

      const label = data[labelKey],
        value = data[valueKey];

      return (
        <ListGroupItem
          key={value}
          as="button"
          type="button"
          action
          onClick={() => this.add(label, value)}
        >
          {label}
        </ListGroupItem>
      );
    });

  renderOverlay() {
    const { filter } = this;
    const { translator, fields, store, labelKey, renderList = this.renderList } = this.props;
    const keyword = filter[labelKey as keyof F] || '';
    const needNew = !store.allItems.some(({ [labelKey]: label }) => label === keyword);
    const listStyle: CSSProperties & { '--bs-list-group-bg': string } = {
      '--bs-list-group-bg': 'transparent',
    };

    return (
      <Card
        translucent
        className="input-group-ignore position-absolute start-0 z-3 min-w-100 overflow-auto shadow-sm"
        style={{ top: '100%', maxHeight: '30vh' }}
        onBlurCapture={this.handleBlur}
      >
        <ScrollList
          {...{ translator, store, filter }}
          // Allow for fractional scroll rounding at the bottom edge.
          rootMargin="0px 0px 1px 0px"
          renderList={allItems => (
            <ListGroup as="div" flush style={listStyle}>
              {needNew && fields?.[0] && (
                <ListGroupItem
                  type="button"
                  action
                  onClick={() => (store.currentOne = { [labelKey]: keyword } as D)}
                >
                  + {keyword}
                </ListGroupItem>
              )}
              {renderList(allItems)}

              {store.downloading > 0 && (
                <ListGroupItem type="button" action disabled aria-label="Loading">
                  <Placeholder animation="glow">
                    <Placeholder width="75%" />
                  </Placeholder>
                </ListGroupItem>
              )}
            </ListGroup>
          )}
        />
      </Card>
    );
  }

  render() {
    const { value, listShown } = this,
      {
        translator,
        fields,
        store,
        labelKey,
        valueKey,
        type = 'search',
        name,
        required,
        readOnly,
        disabled,
        placeholder,
      } = this.props;

    return (
      <InputGroup className="position-relative">
        <InputGroupText
          className="d-flex flex-wrap align-items-center gap-2"
          style={{ maxWidth: '70%', overflowX: 'auto' }}
        >
          <BadgeBar
            className="flex-nowrap w-max"
            list={(value || []).map(({ label }) => ({ text: label }))}
            onDelete={!readOnly && !disabled ? ({}, index) => this.delete(index) : undefined}
          />
        </InputGroupText>

        {listShown && this.renderOverlay()}

        {fields?.[0] && (
          <RestFormModal
            {...{ translator, fields, store }}
            onSubmit={({ [labelKey]: label, [valueKey]: value }) => {
              this.add(label, value);
              this.listShown = false;
            }}
          />
        )}
        <input type="hidden" name={name} value={JSON.stringify(value?.map(({ value }) => value))} />
        <FormControl
          {...{ type, placeholder, required, readOnly, disabled }}
          onChange={({ currentTarget: { value } }) => this.search(value)}
        />
      </InputGroup>
    );
  }
}
