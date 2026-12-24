'use client';

import React, { useState } from 'react';
import { Button } from '../../../components/ui/button';
import { DatePicker } from '../../../components/ui/date-picker';
import { Input } from '../../../components/ui/input';
import { Modal } from '../../../components/ui/modal';
import { Switch } from '../../../components/ui/switch';
import { Textarea } from '../../../components/ui/textarea';
import type { RegistryPage, ScopeState } from './api';
import { ownRule, switchPage, withChange, type Draft } from './draft';

export interface PageSettingsProps {
  page: RegistryPage;
  state: ScopeState;
  draft: Draft;
  onChange: (next: Draft) => void;
  onClose: () => void;
}

/** One page's name, place in the menu, closure message and schedule. Mounted per page. */
export function PageSettings({ page, state, draft, onChange, onClose }: PageSettingsProps) {
  const rule = ownRule(state, draft, 'pages', page.key);
  const [closed, setClosed] = useState(rule?.state === 'closed');
  const [message, setMessage] = useState(rule?.message ?? '');
  const [from, setFrom] = useState(rule?.from ?? '');
  const [until, setUntil] = useState(rule?.until ?? '');
  const savedLabel = state.rules.labels?.[page.key] ?? '';
  const savedOrder = state.rules.order?.[page.key];
  const [label, setLabel] = useState(page.key in draft.labels ? (draft.labels[page.key] ?? '') : savedLabel);
  const [order, setOrder] = useState(String((page.key in draft.order ? draft.order[page.key] : savedOrder) ?? ''));
  const badDates = !!from && !!until && new Date(until) <= new Date(from);
  const iso = (value: string) => (value ? new Date(value).toISOString() : null);

  const submit = () => {
    let next = draft;
    if (closed) next = withChange(state, next, { section: 'pages', key: page.key, state: 'closed', message: message.trim() || null, from: iso(from), until: iso(until) });
    else if (rule?.state === 'closed') next = switchPage(state, next, page.key, true);

    const labels = { ...next.labels };
    if (label.trim() === savedLabel) delete labels[page.key];
    else labels[page.key] = label.trim() || null;
    const orders = { ...next.order };
    const place = order.trim() === '' ? null : Number(order);
    if (place === (savedOrder ?? null)) delete orders[page.key];
    else orders[page.key] = place;
    onChange({ ...next, labels, order: orders });
    onClose();
  };

  return (
    <Modal isOpen onClose={onClose} title={page.label} subtitle={page.path}>
      <div className="space-y-5">
        {!page.locked && (
          <div className="space-y-4">
            <Switch label="اقفل الصفحة" description="تختفي من القائمة، واللي يفتح رابطها يشوف رسالة." checked={closed} onChange={setClosed} />
            {closed && (
              <>
                <Textarea label="الرسالة اللي تظهر (اختياري)" value={message} maxLength={300} placeholder="مثلاً: عندنا تحديث بسيط، وراجعين الليلة." onChange={(e) => setMessage(e.target.value)} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <DatePicker label="تتقفل من" withTime value={from} onValueChange={setFrom} helperText="فاضي = على طول" />
                  <DatePicker label="تفتح لوحدها في" withTime value={until} min={new Date().toISOString()} error={badDates ? 'لازم يكون بعد وقت القفل' : undefined} onValueChange={setUntil} helperText="فاضي = لحد ما تفتحها أنت" />
                </div>
              </>
            )}
          </div>
        )}
        <div className="grid gap-4 border-t border-border-subtle pt-4 sm:grid-cols-[1fr_8rem]">
          <Input label="اسمها عند المستخدمين" value={label} maxLength={60} placeholder={page.label} onChange={(e) => setLabel(e.target.value)} />
          <Input label="ترتيبها" type="number" min={0} max={999} value={order} placeholder="تلقائي" onChange={(e) => setOrder(e.target.value)} />
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>إلغاء</Button>
          <Button disabled={badDates || (closed && !!until && new Date(until) <= new Date())} onClick={submit}>تمام</Button>
        </div>
      </div>
    </Modal>
  );
}
