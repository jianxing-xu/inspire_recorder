import { Controller, Post, UseInterceptors, UploadedFile, UseGuards } from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import type { Express } from 'express'
import { JwtAuthGuard } from '../common/jwt.guard'
import { ConfigService } from '@nestjs/config'

@Controller('upload')
@UseGuards(JwtAuthGuard)
export class UploadController {
  constructor(private readonly config: ConfigService) {}

  @Post('image')
  @UseInterceptors(FileInterceptor('image'))
  uploadImage(@UploadedFile() file: Express.Multer.File) {
    const baseUrl = this.config.get<string>('BASE_URL') ?? 'http://localhost:3000'
    const imageRemoteUrl = `${baseUrl}/uploads/${file.filename}`
    return { imageRemoteUrl, filename: file.filename, size: file.size }
  }
}
