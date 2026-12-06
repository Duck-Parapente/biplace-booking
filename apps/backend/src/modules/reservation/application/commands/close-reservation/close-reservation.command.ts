import { CommandProps, Command } from '@libs/ddd';
import { ReservationEntity } from '@modules/reservation/domain/reservation.entity';
import { FlightLogInputDto } from 'shared';

export class CloseReservationCommand extends Command {
  readonly reservation: ReservationEntity;
  readonly lastLog?: FlightLogInputDto;
  readonly shouldWarnPackOwner: boolean;
  readonly packNote?: string;

  constructor(props: CommandProps<CloseReservationCommand>) {
    super(props);
    this.reservation = props.reservation;
    this.lastLog = props.lastLog;
    this.shouldWarnPackOwner = props.shouldWarnPackOwner;
    this.packNote = props.packNote;
  }
}
