const MAILPIT_URL = 'http://localhost:8025';

interface MailpitSummary {
  ID: string;
}

interface MailpitMessage {
  Subject: string;
  Text: string;
}

export interface ReceivedEmail {
  subject: string;
  text: string;
}

async function get<T>(path: string): Promise<T> {
  const response = await fetch(`${MAILPIT_URL}/api/v1/${path}`);
  if (!response.ok) {
    throw new Error(`Mailpit respondeu ${response.status} para ${path}`);
  }
  return (await response.json()) as T;
}

/** E-mails que o Mailpit recebeu para o endereço, do mais antigo para o mais novo. */
export async function emailsTo(address: string): Promise<ReceivedEmail[]> {
  const query = encodeURIComponent(`to:"${address}"`);
  const { messages } = await get<{ messages: MailpitSummary[] }>(
    `search?query=${query}`,
  );
  const emails: ReceivedEmail[] = [];
  for (const { ID } of messages.toReversed()) {
    const { Subject, Text } = await get<MailpitMessage>(`message/${ID}`);
    emails.push({ subject: Subject, text: Text });
  }
  return emails;
}
