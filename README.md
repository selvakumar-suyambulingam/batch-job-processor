# Transaction Processor
The Transaction Processor is to process transaction requests, post transactions and handle post processing. 

# Table of Contents
[[_TOC_]]

## Local Development

### Setup
* Install an appropriate node version manager.
* Change the node version to the version used by the application in
  production (check `Dockerfile`).
* Make a local config file named `dev.json` in `./config` directory.
  Start by copying `./config/example.json` to `./config/dev.json`
* Update the values in `dev.json` to match your machine settings.
  Check `./config/exmaple.json` for help related to config keys.

>>>
**NOTE:** Ask for help if you are stuck or unclear.
>>>
### Install

```bash
$ npm ci

# OR

$ npm i
```

### Start 
```bash
# if you have set ./config/dev.json
$ node index.js

# OR

# replace <filename> with the name of your config file without extension
$ NODE_ENV=<filename> node index.js


# pretty print logs
$ node index.js | npx pino-pretty
```

### Code Lint
```bash
# see lint errors
$ npm run lint

# auto fix lint errors
$ npm run lint-fix
```
>>>
**NOTE:** Lint auto fix will only fix some error, others will have to fixed
manually
>>>

### Run Test Cases
```bash
# run all the test cases
$ npm test
```

## Build Container
```bash
$ make build

# ignore build cache.
$ make clean-build
```

## Environment Variables
| Name            | Description                                                    |
|-----------------|----------------------------------------------------------------|
| APP_COMMIT_HASH | The git commit hash of the deployed code                       |
| APP_VERSION     | The version of the app                                         |
| NODE_ENV        | The standard env variable used to set the runtime environment  |
| S3_FILE_NAME    | The name of the S3 file to be processed                        |