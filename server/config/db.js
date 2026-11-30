const sql = require('mssql');
require('dotenv').config();

const config = {
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  server: process.env.DB_SERVER,
  database: process.env.DB_NAME,
  port: parseInt(process.env.DB_PORT || '1433', 10),
  options: {
    encrypt: process.env.DB_ENCRYPT === 'true',
    trustServerCertificate: true,
  },
};

const poolPromise = new sql.ConnectionPool(config)
  .connect()
  .then((pool) => {
    console.log('Da ket noi SQL Server thanh cong!');
    return pool;
  })
  .catch((err) => {
    console.error('Loi ket noi SQL Server:', err);
    throw err;
  });

const getPool = () => poolPromise;

const query = async (sqlQuery, params = {}) => {
  const pool = await poolPromise;
  const request = pool.request();
  if (Array.isArray(params)) {
    params.forEach((p) => {
      if (p && p.name !== undefined) {
        p.type ? request.input(p.name, p.type, p.value) : request.input(p.name, p.value);
      }
    });
  } else if (params && typeof params === 'object') {
    Object.entries(params).forEach(([key, val]) => {
      request.input(key, val);
    });
  }
  return request.query(sqlQuery);
};

const testConnection = async () => {
  const pool = await poolPromise;
  const result = await pool.request().query('SELECT DB_NAME() AS databaseName');
  return {
    databaseName: result.recordset[0]?.databaseName || process.env.DB_NAME,
    server: process.env.DB_SERVER,
  };
};

module.exports = {
  sql,
  poolPromise,
  getPool,
  query,
  testConnection,
};