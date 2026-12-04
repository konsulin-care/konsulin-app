import { Button } from '@/components/ui/button';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerTrigger
} from '@/components/ui/drawer';
import { useTranslations } from '@/i18n';
import { SquareCheckIcon, SquareIcon } from 'lucide-react';
import Image from 'next/image';
import { useState } from 'react';

type TestItem = {
  readonly id: number;
  readonly name: string;
};

const testItems: readonly TestItem[] = [
  { id: 1, name: 'BIG 5 Personality Test' },
  { id: 2, name: 'BIG 4 Personality Test' },
  { id: 3, name: 'BIG 3 Personality Test' }
];

/** Objective-finding drawer for selecting psychological test batteries. */
export default function ObjectiveFindingModal({
  objectiveFinding,
  onChange
}: {
  readonly objectiveFinding: readonly boolean[];
  readonly onChange: (items: readonly TestItem[]) => void;
}) {
  const t = useTranslations('assessment');
  const [selectedTest, setSelectedTest] = useState(objectiveFinding);

  /** Toggle selection state for a test item at the given index. */
  const handleSelectedTest = (index: number) => {
    const newTest = [...selectedTest];
    newTest[index] = !newTest[index]; // eslint-disable-line security/detect-object-injection -- computed key from trusted testItems map
    setSelectedTest(newTest);
    onChange(testItems.filter((_item, index) => newTest[index])); // eslint-disable-line security/detect-object-injection -- computed key from trusted testItems map
  };

  return (
    <Drawer>
      <DrawerTrigger className='flex' asChild>
        <Button className='bg-primary text-primary-foreground rounded-xl text-[14px]'>
          {t('add_test')}
        </Button>
      </DrawerTrigger>
      <DrawerContent className='mx-auto max-w-screen-sm p-4'>
        {testItems.map((item, index) => (
          <div
            key={item.id}
            className='card my-4 flex items-center justify-evenly border'
          >
            <div className='bg-muted mr-2 h-[40px] w-[40px] rounded-full p-2'>
              <Image
                className='h-[24px] w-[24px] object-cover'
                src='/images/note.svg'
                width={24}
                height={24}
                alt={t('image_note_alt')}
              />
            </div>
            <div className='mr-auto'>{item.name}</div>
            <button
              type='button'
              aria-label={`Toggle ${item.name}`}
              aria-pressed={selectedTest[index]}
              onClick={() => {
                handleSelectedTest(index);
              }}
            >
              {selectedTest[index] ? (
                <SquareCheckIcon className='text-turquoise-deep' />
              ) : (
                <SquareIcon color='hsla(240,6%,83%,1)' />
              )}
            </button>
          </div>
        ))}
        <DrawerClose>
          <Button className='bg-primary text-primary-foreground w-full rounded-xl p-4 text-[14px]'>
            {t('save_test')}
          </Button>
          <Button className='text-turquoise-deep bg-card w-full rounded-xl p-4 text-[14px]'>
            {t('close')}
          </Button>
        </DrawerClose>
      </DrawerContent>
    </Drawer>
  );
}
