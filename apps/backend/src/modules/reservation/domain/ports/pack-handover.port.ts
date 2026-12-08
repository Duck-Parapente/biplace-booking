export interface HandoverContact {
  id: string;
  firstName: string | null;
  lastName: string | null;
  email: string;
  phoneNumber: string | null;
}

export interface PackHandoverNotice {
  recipient: HandoverContact;
  contact?: HandoverContact;
  role: 'pickup' | 'give';
  previouslyNotified: boolean;
  packId: string;
  packLabel: string;
  reservationId: string;
  startingDate: Date;
}

export abstract class PackHandoverRepositoryPort {
  abstract findDue(start: Date, end: Date, packId?: string): Promise<string[]>;
  abstract findChangedRecipients(reservationId: string): Promise<string[]>;
  abstract deliverIfChanged(
    reservationId: string,
    recipientId: string,
    send: (notice: PackHandoverNotice) => Promise<void>,
  ): Promise<void>;
}
