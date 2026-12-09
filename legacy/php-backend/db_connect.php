<?php
$host = "localhost";
$username = "root";
$password = ""; // Default XAMPP password is empty
$database = "finzsports_db";

$conn = new mysqli($host, $username, $password, $database);

if ($conn->connect_error) {
    die("Connection failed: " . $conn->connect_error);
}
?>