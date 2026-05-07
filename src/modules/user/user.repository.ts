import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, FindOptionsWhere } from 'typeorm';
import { UserEntity } from './entities/user.entity';

const SAFE_SELECT: (keyof UserEntity)[] = [
  'id', 'email', 'fullName', 'role', 'isActive', 'lastLoginAt', 'createdAt', 'updatedAt',
];

@Injectable()
export class UserRepository {
  constructor(
    @InjectRepository(UserEntity)
    private readonly repo: Repository<UserEntity>,
  ) {}

  findById(id: string): Promise<Partial<UserEntity> | null> {
    return this.repo.findOne({
      where: { id },
      select: SAFE_SELECT,
    });
  }

  async list(where: FindOptionsWhere<UserEntity>, page: number, limit: number) {
    const [items, total] = await this.repo.findAndCount({
      where,
      select: SAFE_SELECT,
      skip: (page - 1) * limit,
      take: limit,
      order: { createdAt: 'DESC' },
    });
    return { items, total };
  }

  async create(data: Partial<UserEntity>): Promise<Partial<UserEntity>> {
    const user = this.repo.create(data);
    const saved = await this.repo.save(user);
    const { passwordHash: _, ...safe } = saved;
    return safe;
  }
}
