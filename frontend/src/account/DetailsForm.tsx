import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import dayjs, { type Dayjs } from 'dayjs';
import { useState } from 'react';
import { type Account, postAccount } from './accountApi';
import { useAccount } from './AccountContext';
import { Field, Form, Hint, Message, SelectField, SubmitButton } from './AccountParts';
import { isMinor, PROVINCES, SEX_NAMES } from './personalDetails';
import { useSubmit } from './useSubmit';

const EARLIEST_BIRTH = dayjs('1900-01-01');

/** As YYYY-MM-DD, or null while the date is incomplete or impossible. */
function toBirthDate(date: Dayjs | null): string | null {
  if (!date?.isValid() || date.isBefore(EARLIEST_BIRTH) || date.isAfter(dayjs())) return null;
  return date.format('YYYY-MM-DD');
}

/** The details the club must have. Nobody can use their account before they fill this in. */
export function DetailsForm({ account, onDone }: { account: Account; onDone?: () => void }) {
  const { refresh } = useAccount();
  const { details } = account;
  const [birthDate, setBirthDate] = useState(details.dateOfBirth ? dayjs(details.dateOfBirth) : null);
  const dateOfBirth = toBirthDate(birthDate);
  const { isBusy, error, onSubmit } = useSubmit(async (form) => {
    if (!dateOfBirth) throw new Error('Enter your date of birth as year, month and day.');
    await postAccount('details', { ...Object.fromEntries(form), dateOfBirth });
    await refresh();
    onDone?.();
  });

  return (
    <Form onSubmit={onSubmit}>
      <Hint>
        The club must have these details for everyone. Some are required by law. Only the club’s admins
        can see them.
      </Hint>
      <Field
        label="Full name"
        name="fullName"
        autoComplete="name"
        maxLength={100}
        defaultValue={account.fullName ?? ''}
      />
      <DatePicker
        label="Date of birth"
        format="YYYY-MM-DD"
        views={['year', 'month', 'day']}
        openTo="year"
        minDate={EARLIEST_BIRTH}
        disableFuture
        value={birthDate}
        onChange={setBirthDate}
        slotProps={{ textField: { helperText: 'Year, month, day' } }}
      />
      <SelectField label="Sex" name="sex" options={SEX_NAMES} defaultValue={details.sex ?? ''} />
      <Field
        label="Street address"
        name="street"
        autoComplete="street-address"
        maxLength={200}
        hint="Include your unit number, if you have one."
        defaultValue={details.street ?? ''}
      />
      <Field
        label="City"
        name="city"
        autoComplete="address-level2"
        maxLength={100}
        defaultValue={details.city ?? ''}
      />
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
        <SelectField
          label="Province or territory"
          name="province"
          options={PROVINCES}
          defaultValue={details.province ?? 'AB'}
        />
        <Field
          label="Postal code"
          name="postalCode"
          autoComplete="postal-code"
          maxLength={10}
          pattern="\s*[A-Za-z]\d[A-Za-z][ \-]?\d[A-Za-z]\d\s*"
          title="A Canadian postal code, such as T2X 1Y4"
          defaultValue={details.postalCode ?? ''}
        />
      </Stack>
      <ContactFields
        title="Emergency contact"
        hint="Who we call if you’re hurt."
        prefix="emergency"
        name={details.emergencyName}
        phone={details.emergencyPhone}
      />
      {dateOfBirth && isMinor(dateOfBirth) && (
        <ContactFields
          title="Parent or guardian"
          hint="Needed because you’re under 18. This can be the same person as your emergency contact."
          prefix="guardian"
          name={details.guardianName}
          phone={details.guardianPhone}
        />
      )}
      {error && <Message isError>{error}</Message>}
      <Stack direction="row" spacing={1.5}>
        <SubmitButton isBusy={isBusy}>Save details</SubmitButton>
        {onDone && <Button onClick={onDone}>Cancel</Button>}
      </Stack>
    </Form>
  );
}

function ContactFields({
  title,
  hint,
  prefix,
  name,
  phone,
}: {
  title: string;
  hint: string;
  prefix: 'emergency' | 'guardian';
  name: string | null;
  phone: string | null;
}) {
  const headingId = `${prefix}-heading`;
  return (
    <Stack role="group" aria-labelledby={headingId} spacing={2} sx={{ pt: 1 }}>
      <div>
        <Typography id={headingId} variant="h3" component="h2">
          {title}
        </Typography>
        <Hint>{hint}</Hint>
      </div>
      <Field
        label="Their full name"
        name={`${prefix}Name`}
        autoComplete="off"
        maxLength={100}
        defaultValue={name ?? ''}
      />
      <Field
        label="Their phone number"
        name={`${prefix}Phone`}
        type="tel"
        autoComplete="off"
        maxLength={25}
        pattern="[\d\s\(\)\+.\-]{10,}"
        title="A phone number with its area code, such as 403-555-0123"
        defaultValue={phone ?? ''}
      />
    </Stack>
  );
}
