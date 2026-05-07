import { Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { UserRepository } from './user.repository';
import { CreateUserDto } from './dto/create-user.dto';
import { ListUsersDto } from './dto/list-users.dto';

@Injectable()
export class UserService {
  constructor(private readonly userRepository: UserRepository) {}

  async list(dto: ListUsersDto) {
    const where: any = {};
    if (dto.role) where.role = dto.role;
    const { items, total } = await this.userRepository.list(where, dto.page, dto.limit);
    return { items, total, page: dto.page, limit: dto.limit };
  }

  async getById(id: string) {
    const user = await this.userRepository.findById(id);
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async create(dto: CreateUserDto) {
    const passwordHash = await bcrypt.hash(dto.password, 12);
    try {
      return await this.userRepository.create({
        email: dto.email,
        passwordHash,
        fullName: dto.fullName,
        role: dto.role,
      });
    } catch (e: any) {
      if (e?.code === '23505') throw new ConflictException('Email already exists');
      throw e;
    }
  }
}
