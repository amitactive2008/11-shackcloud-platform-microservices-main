-- engagement-service: MySQL database "engagements". Safe to run on every start.
CREATE TABLE IF NOT EXISTS clients (
    code          VARCHAR(10)  PRIMARY KEY,
    name          VARCHAR(120) NOT NULL UNIQUE,
    contact_name  VARCHAR(120) NOT NULL,
    email         VARCHAR(120) NOT NULL,
    industry      VARCHAR(60)  NOT NULL,
    created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS engagements (
    id             VARCHAR(20)  PRIMARY KEY,
    client_code    VARCHAR(10)  NOT NULL,
    title          VARCHAR(200) NOT NULL,
    status         VARCHAR(20)  NOT NULL,
    monthly_value  BIGINT       NOT NULL,
    quote_number   VARCHAR(20)  UNIQUE,
    account_owner  VARCHAR(60)  NOT NULL,
    started_on     DATE         NOT NULL,
    event_sent     BOOLEAN      NOT NULL DEFAULT TRUE,   -- FALSE until engagement.created has been published
    CONSTRAINT fk_eng_client FOREIGN KEY (client_code) REFERENCES clients(code)
);
