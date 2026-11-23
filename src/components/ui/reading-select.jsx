import React from 'react';
import {Select} from 'radix-ui';
import {Check, ChevronDown} from 'lucide-react';

export default function ReadingSelect({label, options, ...props}){
  return <Select.Root {...props}>
    <Select.Trigger className="reading-select" aria-label={label}>
      <Select.Value/><Select.Icon asChild><ChevronDown size={14}/></Select.Icon>
    </Select.Trigger>
    <Select.Portal><Select.Content position="popper" sideOffset={5} collisionPadding={12} className="reading-options">
      <Select.Viewport>{options.map(([value,text])=><Select.Item key={value} value={String(value)} className="reading-option">
        <Select.ItemText>{text}</Select.ItemText><Select.ItemIndicator><Check aria-hidden="true" size={14}/></Select.ItemIndicator>
      </Select.Item>)}</Select.Viewport>
    </Select.Content></Select.Portal>
  </Select.Root>;
}
