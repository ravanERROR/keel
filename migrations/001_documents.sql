create table if not exists documents (
  collection text not null,
  key text not null,
  doc jsonb not null,
  primary key (collection, key)
);
