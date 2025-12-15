#
# @author Selvakumar Suyambulingam
#
NAME = transaction-processor
VERSION = latest

default: clean-build

.PHONY: build
build:
	docker image build -t $(NAME):$(VERSION) .

.PHONY: clean-build
clean-build:
	docker image build -t $(NAME):$(VERSION) --no-cache .
