import { EventEmitter } from '@libs/database/helpers/event-emitter';
import { EVENT_EMITTER } from '@libs/events/domain/event-emitter.di-tokens';
import { Module } from '@nestjs/common';

import { CreateUserService } from './application/commands/create-user/create-user.service';
import { UpdateUserService } from './application/commands/update-user/update-user.service';
import { NewsAcknowledgementService } from './application/news-acknowledgement.service';
import { GetUserService } from './application/queries/get-user/get-user.service';
import { GetUsersService } from './application/queries/get-users/get-users.service';
import { NewsAcknowledgementRepositoryPort } from './domain/ports/news-acknowledgement.repository.port';
import { AuthProviderAdapter } from './infrastructure/adapters/auth-provider.adapter';
import { CreateUserHttpController } from './infrastructure/http/controllers/create-user.http.controller';
import { GetUserHttpController } from './infrastructure/http/controllers/get-user.http.controller';
import { GetUsersHttpController } from './infrastructure/http/controllers/get-users.http.controller';
import { NewsAcknowledgementHttpController } from './infrastructure/http/controllers/news-acknowledgement.http.controller';
import { UpdateUserHttpController } from './infrastructure/http/controllers/update-user.http.controller';
import { ReservationEndedEventHandler } from './infrastructure/listeners/reservation-ended.event-handler';
import { NewsAcknowledgementRepository } from './infrastructure/persistence/news-acknowledgement.repository';
import { UserRepository } from './infrastructure/persistence/user.repository';
import { AUTH_PROVIDER, USER_REPOSITORY } from './user.di-tokens';

@Module({
  imports: [],
  controllers: [
    CreateUserHttpController,
    GetUserHttpController,
    NewsAcknowledgementHttpController,
    GetUsersHttpController,
    UpdateUserHttpController,
  ],
  providers: [
    CreateUserService,
    GetUserService,
    NewsAcknowledgementService,
    { provide: NewsAcknowledgementRepositoryPort, useClass: NewsAcknowledgementRepository },
    GetUsersService,
    UpdateUserService,
    ReservationEndedEventHandler,
    { provide: USER_REPOSITORY, useClass: UserRepository },
    { provide: 'USER_REPOSITORY_FOR_AUTH', useClass: UserRepository },
    { provide: AUTH_PROVIDER, useClass: AuthProviderAdapter },
    { provide: EVENT_EMITTER, useClass: EventEmitter },
  ],
  exports: [AUTH_PROVIDER],
})
export class UserModule {}
