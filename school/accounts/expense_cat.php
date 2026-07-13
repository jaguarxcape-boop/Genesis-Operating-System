<?php
include_once("../connections/connection.php");
session_start();
	
	 $usid = $_SESSION['userid'];
  	 $name = $_SESSION['username'] ;
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>Expenses</title>
<style type="text/css">
.me1 td{padding:1%; font-size:13px; font-weight:bold; color:#FFF; background-color:#0CC }
</style>
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/main.css" />

<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />
<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>
<script type="text/javascript" src="../script/schooldata.js"> </script>
<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>

</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
		 
                    
                    
                    
                  
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                		
                                		<tr>
                                        
                                        		
 
                                          <td width="78%" class="main_content">
                                                	
                                                    
                                              <table class="ui-corner-all" border="0" id='mid' style="margin-top:-3%;">
                                                    
                                               		  <tr class="me1">
                                               		    <td class="ui-corner-top" colspan="3" style="padding:1%;">SET EXPENSES CATEGORY</td> </tr>
                                                      <tr>
                                                        <td colspan="3" style="color:#09C; font-weight:bold;">Please enter category</td> 
                                                </tr>
      <form name="frm" action="" method="post">
                                                            
        <tr>
          <td width="16%" class="gred">Expenses category</td> <td colspan="2">
          <input type="text" name="cat"  required = "required" size="50" />
       </td></tr>
          
   
                                    <tr id='bgg'>
                                                              <td></td> <td><input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/></td> 
                                                        <td></td></tr>
          </form>           
                                              </table>
                                                
                                  </td>        
                                  </tr>
                                  
       <tr>
       		<td>
            <?php
			if(isset($_POST['send']))
			{
				//get varibles
				
				$ex_name = $_POST['cat'];
				$qu_fetch66 = mysql_query("SELECT category from schoolacc.expenses_cat where category = '$ex_name'");
				if(mysql_num_rows($qu_fetch66) == 1)
				{
				}
				else
				{
				$in_query = mysql_query("insert into schoolacc.expenses_cat
									(category)
									values('$ex_name')") or die(mysql_error());
				}
				
				$qu_fetch = mysql_query("SELECT category from schoolacc.expenses_cat");
				
			
			?>
            <table border="0">
            <tr style="background-color:#336; color:#EEE; font-weight:bold; font-size:14px"> 
            	<td>No. </td>
            	<td>Expenses category  </td>
            </tr>
            
            <?php
			$numb = 1;
				while($rw_fetch = mysql_fetch_array($qu_fetch))
				{
					if($numb%2 ==1 )
					{
			?>
            <tr style="background-color:#DDD">
            <td> <?php  echo $numb;?> </td>
             <td> <?php  echo $rw_fetch['category'];?> </td>
             
             </tr>
           
            
            <?php
					}
				else if($numb%2 ==0 )
					{
			?>
            <tr style="background-color:#AAA">
            <td> <?php  echo $numb;?> </td>
             <td> <?php  echo $rw_fetch['category'];?> </td>
             
             </tr>
            
            
            <?php
					}
					$numb ++;
				}
				
			}
			
			?>
            </table>
         </td>
       </tr>
                      </table>
                                
                                
                                
                                  
                               
          </div><!--ends main content -->
                    
                    
        
        			
                    
                    <div id="footer_top"></div>
                    
        
        
</div>
	<?php
	
	mysql_close($schoolcon);
	?>			
</body>
</html>