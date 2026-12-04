import { db } from '../database';
import { auth } from '../auth';
import { users } from './schema/auth';
import { eq } from 'drizzle-orm';

// ─── 管理員帳號 ───────────────────────────────────────────────────────────────

console.log('正在檢查 管理員帳號 ...');

const adminEmail = 'admin@identity.cmrdb.cs.pu.edu.tw';
const adminName = 'cmrdb_admin';
const adminPassword = 'cmrdb_admin';

let adminUser = await db.query.users.findFirst({
  where: { email: adminEmail },
});

if (adminUser) {
  if (adminUser.emailVerified) {
    console.log('⏭️ 管理員帳號已存在，略過');
  } else {
    await db
      .update(users)
      .set({ emailVerified: true })
      .where(eq(users.id, adminUser.id));
    console.log('✅ 已驗證現有管理員帳號的電子郵件');
  }
  console.log('');
} else {
  try {
    await auth.api.createUser({
      body: {
        data: {
          emailVerified: true,
          username: adminName,
        },
        email: adminEmail,
        name: adminName,
        password: adminPassword,
        role: 'admin',
      },
    });

    adminUser = await db.query.users.findFirst({
      where: { email: adminEmail },
    });
    if (!adminUser) {
      throw new Error('Initial administrator was not created.');
    }

    console.log('✅ 初始管理員使用者建立成功');
    console.log('');
    console.log('請使用以下憑證登入管理員使用者：');
    console.log(`  電子郵件：${adminEmail}`);
    console.log(`  使用者名稱：${adminName}`);
    console.log(`  密碼：${adminPassword}`);
    console.log('');
  } catch (error) {
    console.error('❌ 初始管理員使用者無法建立：', error);
    throw error;
  }
}
