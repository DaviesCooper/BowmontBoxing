import { MigrationInterface, QueryRunner } from "typeorm";

export class AddAccounts1798599113709 implements MigrationInterface {
    name = 'AddAccounts1798599113709'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "account" ("id" int NOT NULL IDENTITY(1,1), "email" nvarchar(254) NOT NULL, "emailVerifiedAt" datetimeoffset, "fullName" nvarchar(100), "passwordHash" varchar(255), "role" varchar(20) NOT NULL, "createdAt" datetimeoffset NOT NULL, CONSTRAINT "PK_54115ee388cdb6d86bb4bf5b2ea" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_4c8f96ccf523e9a3faefd5bdd4" ON "account" ("email") `);
        await queryRunner.query(`CREATE TABLE "accountIdentity" ("provider" varchar(20) NOT NULL, "subject" varchar(255) COLLATE Latin1_General_100_BIN2 NOT NULL, "accountId" int NOT NULL, CONSTRAINT "PK_19281902f93f02ae2cda47673e8" PRIMARY KEY ("provider", "subject"))`);
        await queryRunner.query(`CREATE INDEX "IDX_91f10212d74eb3c323c1c4db75" ON "accountIdentity" ("accountId") `);
        await queryRunner.query(`CREATE TABLE "accountSession" ("tokenHash" char(64) NOT NULL, "accountId" int NOT NULL, "expiresAt" datetimeoffset NOT NULL, CONSTRAINT "PK_6c21bd8f29aa55019a14c312600" PRIMARY KEY ("tokenHash"))`);
        await queryRunner.query(`CREATE INDEX "IDX_d51a080a254058ee0f0e46b08d" ON "accountSession" ("accountId") `);
        await queryRunner.query(`CREATE TABLE "accountToken" ("tokenHash" char(64) NOT NULL, "purpose" varchar(20) NOT NULL, "accountId" int NOT NULL, "expiresAt" datetimeoffset NOT NULL, CONSTRAINT "PK_d3e3e87cfb2ee14dc57ceef19df" PRIMARY KEY ("tokenHash"))`);
        await queryRunner.query(`CREATE INDEX "IDX_98ad1238ec3752471378b19827" ON "accountToken" ("accountId") `);
        await queryRunner.query(`ALTER TABLE "accountIdentity" ADD CONSTRAINT "FK_91f10212d74eb3c323c1c4db757" FOREIGN KEY ("accountId") REFERENCES "account"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "accountSession" ADD CONSTRAINT "FK_d51a080a254058ee0f0e46b08dc" FOREIGN KEY ("accountId") REFERENCES "account"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "accountToken" ADD CONSTRAINT "FK_98ad1238ec3752471378b198279" FOREIGN KEY ("accountId") REFERENCES "account"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "accountToken" DROP CONSTRAINT "FK_98ad1238ec3752471378b198279"`);
        await queryRunner.query(`ALTER TABLE "accountSession" DROP CONSTRAINT "FK_d51a080a254058ee0f0e46b08dc"`);
        await queryRunner.query(`ALTER TABLE "accountIdentity" DROP CONSTRAINT "FK_91f10212d74eb3c323c1c4db757"`);
        await queryRunner.query(`DROP INDEX "IDX_98ad1238ec3752471378b19827" ON "accountToken"`);
        await queryRunner.query(`DROP TABLE "accountToken"`);
        await queryRunner.query(`DROP INDEX "IDX_d51a080a254058ee0f0e46b08d" ON "accountSession"`);
        await queryRunner.query(`DROP TABLE "accountSession"`);
        await queryRunner.query(`DROP INDEX "IDX_91f10212d74eb3c323c1c4db75" ON "accountIdentity"`);
        await queryRunner.query(`DROP TABLE "accountIdentity"`);
        await queryRunner.query(`DROP INDEX "IDX_4c8f96ccf523e9a3faefd5bdd4" ON "account"`);
        await queryRunner.query(`DROP TABLE "account"`);
    }

}
