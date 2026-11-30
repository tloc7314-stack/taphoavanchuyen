const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const authType = (process.env.DB_AUTH_TYPE || 'windows').toLowerCase();
const sql = authType === 'windows' ? require('mssql/msnodesqlv8') : require('mssql');

const buildDbConfig = () => {
  const server = process.env.DB_SERVER || 'localhost';
  const database = process.env.DB_NAME || 'ql_taphoa';
  const driver = process.env.DB_DRIVER || 'ODBC Driver 17 for SQL Server';
  const trustCert = process.env.DB_TRUST_SERVER_CERTIFICATE !== 'false';

  if (authType === 'windows') {
    return {
      connectionString: `Driver={${driver}};Server=${server};Database=${database};Trusted_Connection=Yes;TrustServerCertificate=${trustCert ? 'Yes' : 'No'};`,
    };
  }

  return {
    server,
    database,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    options: {
      encrypt: false,
      trustServerCertificate: trustCert,
    },
    pool: {
      max: 10,
      min: 0,
      idleTimeoutMillis: 30000,
    },
  };
};

let poolPromise = null;

/**
 * Lấy hoặc khởi tạo Connection Pool dùng chung cho toàn bộ backend.
 */
async function getPool() {
  if (!poolPromise) {
    const config = buildDbConfig();
    const pool = new sql.ConnectionPool(config);
    poolPromise = pool.connect().catch((err) => {
      poolPromise = null;
      throw err;
    });
  }
  return poolPromise;
}

/**
 * Thực thi truy vấn T-SQL tham số hóa an toàn.
 */
async function query(sqlText, params = {}) {
  const pool = await getPool();
  const request = pool.request();
  for (const [key, value] of Object.entries(params)) {
    request.input(key, value);
  }
  return request.query(sqlText);
}

/**
 * Kiểm tra kết nối tới SQL Server ql_taphoa.
 */
async function testConnection() {
  const result = await query('SELECT DB_NAME() AS databaseName, @@SERVERNAME AS serverName, GETDATE() AS serverTime');
  return result.recordset[0];
}

module.exports = {
  sql,
  getPool,
  query,
  testConnection,
  authType,
};
