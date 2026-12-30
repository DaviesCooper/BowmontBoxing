import Link from '@mui/material/Link';
import { InfoList } from './InfoList';
import { formatDate, type PersonalDetails, SEX_NAMES } from './personalDetails';

export function DetailsList({ details }: { details: PersonalDetails }) {
  return (
    <InfoList
      items={{
        'Date of birth': details.dateOfBirth ? formatDate(details.dateOfBirth) : 'Missing',
        Sex: details.sex ? SEX_NAMES[details.sex] : 'Missing',
        Address: details.street ? (
          <>
            {details.street}
            <br />
            {details.city}, {details.province} {details.postalCode}
          </>
        ) : (
          'Missing'
        ),
        'Emergency contact': <Contact name={details.emergencyName} phone={details.emergencyPhone} />,
        'Parent or guardian': details.guardianName && (
          <Contact name={details.guardianName} phone={details.guardianPhone} />
        ),
      }}
    />
  );
}

function Contact({ name, phone }: { name: string | null; phone: string | null }) {
  if (!name || !phone) return 'Missing';
  return (
    <>
      {name}
      <br />
      <Link href={`tel:${phone}`}>{phone}</Link>
    </>
  );
}
