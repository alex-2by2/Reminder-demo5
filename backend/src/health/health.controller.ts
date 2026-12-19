import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection } from 'mongoose';

@Controller('health')
export class HealthController {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  // Liveness is intentionally independent of MongoDB so orchestrators do not
  // restart a healthy process just because a dependency is temporarily down.
  @Get('live')
  getLiveness(): { status: 'ok'; service: string } {
    return { status: 'ok', service: 'easy-life-tools-api' };
  }

  // Keep the existing /health contract as the Render readiness check.
  @Get()
  getHealth(): { status: 'ok'; service: string } {
    if (this.connection.readyState !== 1) {
      throw new ServiceUnavailableException({
        status: 'unavailable',
        database: 'disconnected',
      });
    }
    return { status: 'ok', service: 'easy-life-tools-api' };
  }

  @Get('ready')
  getReadiness(): { status: 'ok'; service: string } {
    return this.getHealth();
  }
}
