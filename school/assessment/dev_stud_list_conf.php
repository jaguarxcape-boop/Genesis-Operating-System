<?php
include_once("../connections/connection.php");	
	$class = $_GET['class'];
	$studid = $_GET['studid'];
	
	$ctstud = count($studid);
	echo $ctstud; 
		/// get current session
		$qusession = mysql_query("SELECT session from schoolassess.current_session");
		$rwsession = mysql_fetch_assoc($qusession);
		$csession = $rwsession['session'];
		
	$listquery = mysql_query("SELECT  subid, code, subj_name from schoolassess.dev_subj");
		
		while($subject = mysql_fetch_array($listquery))
	{
		$insub = $subject['code'];
		$instud = $studid;
			//echo $insub . "  ". $instud;
	// insert students into assessment table
		$query_p_duplication = mysql_query("SELECT * from schoolassess.progress
										WHERE studid = '$instud' and session = '$csession' and
										 code ='$insub'");
		if(mysql_num_rows($query_p_duplication) == 1)
		{
			echo "Student with id " . $instud . " assessment has already been added";
		}
		else
		{
	
	$quassessment = mysql_query("insert into schoolassess.progress
								(studid, session, code,cid)
								values('$instud','$csession','$insub','$class')") or die(mysql_error());
		}
		
	
	}

	echo "Students subjects added successfully";
	
	function preventDuplication()
	{
		
		
	}

?><?php
	
	mysql_close($schoolcon);
	?>	