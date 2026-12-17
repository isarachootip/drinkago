import { Controller, Get, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { BagLedgerService } from './bags/bag-ledger.service';
import { CatalogController } from './catalog/catalog.controller';
import { ChatInboxController } from './chat/chat-inbox.controller';
import { ChatInboxService } from './chat/chat-inbox.service';
import { AuthGuard, Public } from './common/auth';
import { ErrorFilter } from './common/errors';
import { IdempotencyInterceptor } from './common/idempotency.interceptor';
import { IdempotencyService } from './common/idempotency.service';
import { APP_CONFIG, AppConfig, loadConfig } from './config';
import { AdminManagementController } from './customers/admin-management.controller';
import { AdminCustomersController, MeController } from './customers/customers.controller';
import { LineAuthController } from './customers/line-auth.controller';
import { LineAuthService } from './customers/line-auth.service';
import { UsersAdminController } from './customers/users-admin.controller';
import { DbModule } from './db/db.module';
import { MeetupEventsController } from './events/meetup-events.controller';
import { MeetupEventsService } from './events/meetup-events.service';
import { LineCartService } from './line/line-cart.service';
import { LineCheckoutService } from './line/line-checkout.service';
import { LinePaymentReorderService } from './line/line-payment-reorder.service';
import { LineRichMenuService } from './line/line-rich-menu.service';
import { LineStatusService } from './line/line-status.service';
import { DefaultLineAudioFetcher, LINE_AUDIO_FETCHER, LineVoiceAiService } from './line/line-voice-ai.service';
import { LineWebhookController } from './line/line-webhook.controller';
import { NotificationsService } from './notifications/notifications.service';
import { OrdersController, RiderController } from './orders/orders.controller';
import { OrdersService } from './orders/orders.service';
import { ShopConfigController } from './shop-config/shop-config.controller';
import { ShopConfigService } from './shop-config/shop-config.service';
import { StationsController } from './stations/stations.controller';
import { StationsService } from './stations/stations.service';
import { LocalStorageService } from './uploads/local-storage.service';
import { FILE_STORAGE } from './uploads/storage.interface';
import { UploadsController } from './uploads/uploads.controller';
import { VoiceConfigService } from './voice/voice-config.service';
import { VoiceController } from './voice/voice.controller';
import { DefaultVoiceGeminiClient, VOICE_GEMINI_CLIENT } from './voice/voice-gemini.client';
import { VoiceLineSyncService } from './voice/voice-line-sync.service';
import { VoiceOrderService } from './voice/voice-order.service';
import { VoiceSessionService } from './voice/voice-session.service';

@Controller('health')
class HealthController {
  @Get()
  @Public()
  health() {
    return { ok: true };
  }
}

@Module({})
export class AppModule {
  static forRoot(cfg: AppConfig = loadConfig()) {
    return {
      module: AppModule,
      imports: [
        { module: ConfigHolder, providers: [{ provide: APP_CONFIG, useValue: cfg }], exports: [APP_CONFIG], global: true },
        DbModule,
        ThrottlerModule.forRoot([{ ttl: 60000, limit: 120 }]),
      ],
      controllers: [
        HealthController,
        MeController,
        AdminCustomersController,
        AdminManagementController,
        LineAuthController,
        UsersAdminController,
        CatalogController,
        MeetupEventsController,
        OrdersController,
        RiderController,
        ShopConfigController,
        StationsController,
        LineWebhookController,
        UploadsController,
        VoiceController,
        ChatInboxController,
      ],
      providers: [
        BagLedgerService,
        ChatInboxService,
        LineAuthService,
        MeetupEventsService,
        ShopConfigService,
        StationsService,
        NotificationsService,
        OrdersService,
        LineCartService,
        LineCheckoutService,
        LinePaymentReorderService,
        LineRichMenuService,
        LineStatusService,
        LineVoiceAiService,
        VoiceConfigService,
        VoiceSessionService,
        VoiceLineSyncService,
        VoiceOrderService,
        IdempotencyService,
        IdempotencyInterceptor,
        { provide: LINE_AUDIO_FETCHER, useClass: DefaultLineAudioFetcher },
        { provide: VOICE_GEMINI_CLIENT, useClass: DefaultVoiceGeminiClient },
        { provide: FILE_STORAGE, useClass: LocalStorageService },
        { provide: APP_GUARD, useClass: ThrottlerGuard },
        { provide: APP_GUARD, useClass: AuthGuard },
        { provide: APP_FILTER, useClass: ErrorFilter },
      ],
    };
  }
}

@Module({})
class ConfigHolder {}
