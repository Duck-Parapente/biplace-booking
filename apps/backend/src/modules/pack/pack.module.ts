import { EventEmitter } from '@libs/database/helpers/event-emitter';
import { EVENT_EMITTER } from '@libs/events/domain/event-emitter.di-tokens';
import { UserModule } from '@modules/user/user.module';
import { Module } from '@nestjs/common';

import { CreatePackService } from './application/commands/create-pack/create-pack.service';
import { CreatePackNoteService } from './application/commands/create-pack-note/create-pack-note.service';
import { UpdatePackService } from './application/commands/update-pack/update-pack.service';
import { UpdatePackNoteService } from './application/commands/update-pack-note/update-pack-note.service';
import { GetPackNotesService } from './application/queries/get-pack-notes/get-pack-notes.service';
import { GetPacksService } from './application/queries/get-packs/get-packs.service';
import { CreatePackNoteHttpController } from './infrastructure/http/controllers/create-pack-note.http.controller';
import { CreatePackHttpController } from './infrastructure/http/controllers/create-pack.http.controller';
import { GetPackNotesHttpController } from './infrastructure/http/controllers/get-pack-notes.http.controller';
import { GetPacksHttpController } from './infrastructure/http/controllers/get-packs.http.controller';
import { UpdatePackNoteHttpController } from './infrastructure/http/controllers/update-pack-note.http.controller';
import { UpdatePackHttpController } from './infrastructure/http/controllers/update-pack.http.controller';
import { PackReservationClosedEventHandler } from './infrastructure/listeners/reservation-closed.event-handler';
import { PackManagerRoleSync } from './infrastructure/persistence/pack-manager-role-sync';
import { PackNoteRepository } from './infrastructure/persistence/pack-note.repository';
import { PackRepository } from './infrastructure/persistence/pack.repository';
import { PACK_NOTE_REPOSITORY, PACK_REPOSITORY } from './pack.di-tokens';

@Module({
  imports: [UserModule],
  controllers: [
    CreatePackHttpController,
    GetPacksHttpController,
    UpdatePackHttpController,
    CreatePackNoteHttpController,
    GetPackNotesHttpController,
    UpdatePackNoteHttpController,
  ],
  providers: [
    CreatePackService,
    GetPacksService,
    UpdatePackService,
    CreatePackNoteService,
    UpdatePackNoteService,
    GetPackNotesService,
    PackReservationClosedEventHandler,
    PackManagerRoleSync,
    { provide: PACK_REPOSITORY, useClass: PackRepository },
    { provide: PACK_NOTE_REPOSITORY, useClass: PackNoteRepository },
    { provide: EVENT_EMITTER, useClass: EventEmitter },
  ],
  exports: [GetPacksService],
})
export class PackModule {}
