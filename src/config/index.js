import connect from './db.js'
import config from './setting.js'
import dotenv from "dotenv";
dotenv.config();
// import { createRedisConnection, redisClient } from './redis.js'
// import { s3Uploader } from './uploader.js'

export { connect, config };