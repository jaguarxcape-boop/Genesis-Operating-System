<?php
	include_once("../connections/connection.php");	
	
	$studid = $_POST['studid'];
	$trans = $_POST['trans'];
	$tr_date = $_POST['tr_date'];
	$remark = $_POST['remark'];
	$cause = $_POST['cause'];
	$dt_tr = getDate1($tr_date);

	function getDate1($tr_date)
		{
			$day = substr($tr_date,3,2);
			$mon = substr($tr_date,0,2);
			$year = substr($tr_date,6,4);
			
			$date = $year. '-'.$mon. '-'.$day;
			return $date;
			
		}

	//get current year
	$qu_yr = mysql_query("SELECT year from schoolassess.current_session") or die(mysql_error());
	$ft_yr  = mysql_fetch_array($qu_yr);
	$yr = $ft_yr['year'];	
	$query = mysql_query("UPDATE schoolinfo.student_tb
							set transfere = '$trans', trans_date = '$dt_tr', trans_remark = '$remark', trans_cause = '$cause',
							trans_year = '$yr'
							WHERE studid = '$studid'") or die(mysql_error());
							
	mysql_close($schoolcon);
	
	header("Location: transfere1.php");
?>