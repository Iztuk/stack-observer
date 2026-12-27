package main

import (
	"fmt"
	"log"
	"net/http"

	"github.com/google/uuid"
	"github.com/gorilla/mux"
)

func main() {
	router := mux.NewRouter()

	router.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprintf(w, "Request ID: %s\n", uuid.NewString())
	}).Methods(http.MethodGet)

	log.Println("Test server listening on localhost:8081")

	log.Fatal(http.ListenAndServe("127.0.0.1:8081", router))
}
