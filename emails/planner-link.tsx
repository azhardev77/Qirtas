import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Preview,
  Section,
  Text,
} from '@react-email/components';

export type PlannerLinkEmailProps = {
  downloadUrl: string;
  plannerTitle?: string;
  expiresInDays?: number;
  maxDownloads?: number;
};

export function PlannerLinkEmail({
  downloadUrl,
  plannerTitle = 'Qirtas Daily & Ramadan Planner',
  expiresInDays = 7,
  maxDownloads = 5,
}: PlannerLinkEmailProps) {
  return (
    <Html lang="en">
      <Head />
      <Preview>Your personal download link for the {plannerTitle}.</Preview>
      <Body style={styles.body}>
        <Container style={styles.container}>
          <Heading style={styles.heading}>Your {plannerTitle} Is Ready</Heading>
          <Text style={styles.text}>
            As-salamu alaykum — thank you for requesting the free Qirtas
            planner. Use the button below to open your personal confirmation
            page and start your download.
          </Text>
          <Section style={styles.buttonSection}>
            <Button style={styles.button} href={downloadUrl}>
              Open Download Page
            </Button>
          </Section>
          <Text style={styles.muted}>
            This personal link expires in {expiresInDays} days and allows up to{' '}
            {maxDownloads} downloads. Please do not forward it.
          </Text>
          <Hr style={styles.hr} />
          <Text style={styles.fallback}>
            If the button does not work, copy and paste this URL into your
            browser: {downloadUrl}
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

const styles = {
  body: {
    backgroundColor: '#0B2B22',
    color: '#F5F2EB',
    fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
    margin: '0',
    padding: '32px 16px',
  },
  container: {
    backgroundColor: '#0F382C',
    border: '1px solid rgba(226, 194, 117, 0.25)',
    borderRadius: '12px',
    margin: '0 auto',
    maxWidth: '500px',
    padding: '32px 24px',
  },
  heading: {
    color: '#F5F2EB',
    fontSize: '24px',
    fontWeight: '600',
    lineHeight: '1.3',
    margin: '0 0 16px',
  },
  text: {
    color: '#F5F2EB',
    fontSize: '15px',
    lineHeight: '1.6',
    margin: '0 0 24px',
  },
  buttonSection: {
    margin: '0 0 24px',
    textAlign: 'center' as const,
  },
  button: {
    backgroundColor: '#E2C275',
    borderRadius: '9999px',
    color: '#0B2B22',
    display: 'inline-block',
    fontSize: '14px',
    fontWeight: '600',
    padding: '14px 28px',
    textDecoration: 'none',
  },
  muted: {
    color: '#A3B8B0',
    fontSize: '13px',
    lineHeight: '1.5',
    margin: '0 0 16px',
  },
  hr: {
    borderColor: 'rgba(226, 194, 117, 0.25)',
    margin: '16px 0',
  },
  fallback: {
    color: '#A3B8B0',
    fontSize: '12px',
    lineHeight: '1.5',
    margin: '0',
    wordBreak: 'break-all' as const,
  },
};
