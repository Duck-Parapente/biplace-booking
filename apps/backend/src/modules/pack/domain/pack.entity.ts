import { AggregateRoot, AggregateID, DomainEventMetadata } from '@libs/ddd';
import { DateValueObject } from '@libs/ddd/date.value-object';
import { UUID } from '@libs/ddd/uuid.value-object';

import { PackCreatedDomainEvent } from './events/pack-created.domain-event';
import { PackUpdatedDomainEvent } from './events/pack-updated.domain-event';
import { CreatePackProps, PackProps, UpdatePackProps } from './pack.types';

export class PackEntity extends AggregateRoot<PackProps> {
  protected readonly _id!: AggregateID;

  static create(profile: CreatePackProps, metadata: DomainEventMetadata): PackEntity {
    const id = UUID.random();
    const user = new PackEntity({
      id,
      createdAt: DateValueObject.fromDate(new Date()),
      props: {
        ...profile,
        isArchived: profile.isArchived ?? false,
        flightsCount: profile.flightsCount ?? 0,
        flightsHours: profile.flightsHours ?? 0,
        description: profile.description ?? null,
        details: profile.details ?? null,
        lastControlDate: profile.lastControlDate ?? null,
        lastRescueFoldingDate: profile.lastRescueFoldingDate ?? null,
        order: 1000, // default order, should be set properly after creation
      },
    });
    user.addEvent(
      new PackCreatedDomainEvent({
        aggregateId: id,
        profile,
        metadata,
      }),
    );
    return user;
  }

  update(updates: UpdatePackProps, metadata: DomainEventMetadata): void {
    Object.assign(this.props, updates);

    this.addEvent(
      new PackUpdatedDomainEvent({
        aggregateId: this.id,
        updates,
        metadata,
      }),
    );
  }

  get isArchived() {
    return this.props.isArchived;
  }

  get label() {
    return this.props.label;
  }

  get flightsHours() {
    return this.props.flightsHours;
  }

  get description() {
    return this.props.description;
  }

  get details() {
    return this.props.details;
  }

  get lastControlDate() {
    return this.props.lastControlDate;
  }

  get lastRescueFoldingDate() {
    return this.props.lastRescueFoldingDate;
  }

  get flightsCount() {
    return this.props.flightsCount;
  }

  get ownerId() {
    return this.props.ownerId;
  }

  get order() {
    return this.props.order;
  }

  validate(): void {
    // entity business rules validation to protect it's invariant before saving entity to a database
  }
}
