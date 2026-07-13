<?php
	include_once("../connections/connection.php");	
	
	$studid = $_POST['studid'];
	$trans = $_POST['trans'];
	$tdate = $_POST['tdate'];

	$tt = getDate1($tdate);
	
	$query = mysql_query("UPDATE schoolinfo.staff_tb
							set transfer = '$trans', date_trans = '$tt'
							WHERE staffid = '$studid'") or die(mysql_error());
							
	
	function getDate1($date1)
		{
			$day = substr($date1,3,2);
			$mon = substr($date1,0,2);
			$year = substr($date1,6,4);
			
			$date = $year. '-'.$mon. '-'.$day;
			return $date;	
		}
		
	mysql_close($schoolcon);	
	header("Location: transfere1.php");
?>