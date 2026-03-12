import { Module } from '@nestjs/common'
import { MulterModule } from '@nestjs/platform-express'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { diskStorage } from 'multer'
import { extname } from 'path'
import { v4 as uuidv4 } from 'uuid'
import { UploadController } from './upload.controller'
import * as fs from 'fs'

@Module({
  imports: [
    MulterModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const uploadDir = config.get<string>('UPLOAD_DIR') ?? './uploads'
        if (!fs.existsSync(uploadDir)) {
          fs.mkdirSync(uploadDir, { recursive: true })
        }
        return {
          storage: diskStorage({
            destination: uploadDir,
            filename: (_req, file, cb) => {
              cb(null, `${uuidv4()}${extname(file.originalname)}`)
            }
          }),
          limits: { fileSize: 10 * 1024 * 1024 } // 10MB
        }
      }
    })
  ],
  controllers: [UploadController]
})
export class UploadModule {}
