<?php
header("Access-Control-Allow-Origin: *");
header("Content-Type: application/json");
require_once 'db_connect.php';

$type = $_GET['type'] ?? '';
$date = $_GET['date'] ?? date('Y-m-d');
$time = $_GET['time'] ?? date('H:i:s');

// 1. Define Holidays
$publicHolidays = ['2026-07-07', '2026-08-31', '2026-09-16', '2026-12-25'];

// 2. Determine dayGroup
if (in_array($date, $publicHolidays)) {
    $dayGroup = 'PH';
} else {
    $dayOfWeek = date('N', strtotime($date)); // 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat, 7=Sun

    if ($type == 'Badminton') {
        if ($dayOfWeek <= 4) $dayGroup = 'Mon-Thu';
        elseif ($dayOfWeek <= 6) $dayGroup = 'Fri-Sat';
        else $dayGroup = 'Sun';
    } 
    elseif ($type == 'Pickleball_Rubber') {
        if ($dayOfWeek == 1) $dayGroup = 'Mon';
        elseif ($dayOfWeek >= 2 && $dayOfWeek <= 4) $dayGroup = 'Tue-Thu';
        elseif ($dayOfWeek <= 6) $dayGroup = 'Fri-Sat';
        else $dayGroup = 'Sun';
    } 
    elseif ($type == 'Pickleball_Standard') {
        if ($dayOfWeek <= 6) $dayGroup = 'Mon-Thu'; // Matches your table
        else $dayGroup = 'Sun';
    } 
    else { // Futsal
        if ($dayOfWeek == 1) $dayGroup = 'Mon';
        elseif ($dayOfWeek >= 2 && $dayOfWeek <= 4) $dayGroup = 'Tue-Thu';
        elseif ($dayOfWeek <= 6) $dayGroup = 'Fri-Sat';
        else $dayGroup = 'Sun';
    }
}

// 3. Query
$sql = "SELECT hourlyRate FROM pricing_rules 
        WHERE facilityType = ? AND dayGroup = ? AND ? BETWEEN startTime AND endTime";

$stmt = $conn->prepare($sql);
$stmt->bind_param("sss", $type, $dayGroup, $time);
$stmt->execute();
$result = $stmt->get_result();
$row = $result->fetch_assoc();

echo json_encode(['price' => $row['hourlyRate'] ?? 0]);
$stmt->close();
$conn->close();
?>