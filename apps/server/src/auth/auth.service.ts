import { Injectable, UnauthorizedException } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { UsersService } from '../users/users.service'

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService
  ) {}

  async register(email: string, password: string) {
    const user = await this.usersService.create(email, password)
    const payload = { sub: user.id, email: user.email }
    return { access_token: this.jwtService.sign(payload) }
  }

  async login(email: string, password: string) {
    const user = await this.usersService.findByEmail(email)
    if (!user) throw new UnauthorizedException('Invalid credentials')
    const valid = await this.usersService.validatePassword(user, password)
    if (!valid) throw new UnauthorizedException('Invalid credentials')
    const payload = { sub: user.id, email: user.email }
    return { access_token: this.jwtService.sign(payload) }
  }
}
